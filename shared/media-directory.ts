// Media Directory: who reported what, from the bylines on the public news
// stories a firm already collects, plus a short hand-checked list of
// broadcasters. Fixed rules only: no model, no scores, no guesses about a
// person's views, and no contact details beyond an outlet's own public page.

export type OutletKey = "hill" | "politico" | "rollcall" | "military" | "defense" | "fnn" | "pbs" | "npr" | "task" | "ap" | "reuters" | "nbc" | "cbs" | "abc" | "fox" | "cnn";

export type Outlet = {
  name: string;
  /** Host its stories must be on. Absent: no feed of ours, or a wire service carried by others. */
  host?: string;
  /** Names the news feeds save it under. */
  sources?: string[];
  /** Same publisher and newsroom contacts, so one reporter isn't listed twice. */
  group?: string;
  contact: { label: string; url: string };
};

/** Every contact page and role below was opened and read on this day. */
export const MEDIA_CHECKED = "2026-12-24";

export const OUTLETS: Record<OutletKey, Outlet> = {
  hill: { name: "The Hill", host: "thehill.com", sources: ["The Hill"], contact: { label: "The Hill: contact", url: "https://thehill.com/contact/" } },
  politico: { name: "Politico", host: "politico.com", sources: ["Politico"], contact: { label: "Politico: contact us", url: "https://www.politico.com/contact-us" } },
  rollcall: { name: "Roll Call", host: "rollcall.com", sources: ["Roll Call"], contact: { label: "Roll Call: newsroom contacts", url: "https://rollcall.com/about/contact-cq-roll-call" } },
  military: { name: "Military Times", host: "militarytimes.com", sources: ["Military Times"], group: "sightline", contact: { label: "Military Times: contact us", url: "https://www.militarytimes.com/contact-us/" } },
  defense: { name: "Defense News", host: "defensenews.com", sources: ["Defense News"], group: "sightline", contact: { label: "Defense News: contact us", url: "https://www.defensenews.com/contact-us/" } },
  fnn: { name: "Federal News Network", host: "federalnewsnetwork.com", sources: ["Federal News Network"], contact: { label: "Federal News Network: contact us", url: "https://federalnewsnetwork.com/contact-us/" } },
  pbs: { name: "PBS News", host: "pbs.org", sources: ["PBS NewsHour Politics"], contact: { label: "PBS News: contact us", url: "https://www.pbs.org/newshour/about/contact-us" } },
  npr: { name: "NPR", host: "npr.org", sources: ["NPR Politics"], contact: { label: "NPR: contact", url: "https://help.npr.org/contact/s/" } },
  task: { name: "Task & Purpose", host: "taskandpurpose.com", sources: ["Task & Purpose"], contact: { label: "Task & Purpose: masthead and tips", url: "https://taskandpurpose.com/about-task-purpose/" } },
  ap: { name: "Associated Press", contact: { label: "Associated Press: contact us", url: "https://www.ap.org/contact-us/" } },
  reuters: { name: "Reuters", contact: { label: "Reuters: contact", url: "https://reutersagency.com/contact-us/" } },
  nbc: { name: "NBC News", contact: { label: "NBC News: contact us", url: "https://www.nbcnews.com/information/nbc-news-info/contact-us-n1232521" } },
  cbs: { name: "CBS News", contact: { label: "CBS: show feedback", url: "https://www.cbs.com/showfeedback/" } },
  abc: { name: "ABC News", contact: { label: "ABC News: contact", url: "https://abcnews.com/contact" } },
  fox: { name: "Fox News", contact: { label: "Fox News: contact", url: "https://www.foxnews.com/contact" } },
  cnn: { name: "CNN", contact: { label: "CNN: contact us", url: "https://help.cnn.com/us/ContactUs" } },
};

/** `outlet`: whose site it ran on, which for a wire reporter isn't their employer. */
export type MediaStory = { title: string; url: string; date: string; outlet: string };

export type MediaRole = { title: string; program?: string; url: string };

export type MediaPerson = {
  id: string;
  name: string;
  outlet: string;
  outletKey: OutletKey;
  /** Other outlets that ran the stories: a wire service's customers, or a sister title. */
  carriedBy: string[];
  onAir: boolean;
  /** Read on the outlet's own page. Null when we only have bylines. */
  role: MediaRole | null;
  /** The outlet's own sections these stories were filed under. */
  sections: string[];
  stories: MediaStory[];
  /** Stories found: only those on the topic when `matched`, otherwise all of theirs. */
  total: number;
  /** Listed for what they reported, not because the search was their name or outlet. */
  matched: boolean;
  contact: { label: string; url: string };
};

export type MediaSearch = {
  people: MediaPerson[];
  total: number;
  /** What was matched on; null when nothing was searched for. */
  topic: string | null;
  outlets: { key: OutletKey; name: string; people: number }[];
  /** Newest story held, and how far back the list goes. */
  newest: string | null;
  days: number;
  stories: number;
};

export const MEDIA_QUERY_MAX = 200;

export const MEDIA_LIMITS =
  "From bylines on public stories we already collect, so it isn't every reporter or outlet. A byline shows past work, not a current beat. We don't list personal details, guess at anyone's views, rank influence or contact anyone for you.";

// ── Broadcasters ────────────────────────────────────────────────────────────
// Roles come from each outlet's own page, and every entry has a dated program
// that names the person. An official page can be out of date, so nobody is
// listed on a role page alone.

export type Broadcaster = { name: string; outlet: OutletKey; role: MediaRole; evidence: Omit<MediaStory, "outlet"> };

export const BROADCASTERS: Broadcaster[] = [
  { name: "Kristen Welker", outlet: "nbc", role: { title: "Moderator", program: "Meet the Press", url: "https://www.nbcnews.com/meet-the-press" }, evidence: { title: "Meet the Press transcript, December 20, 2026", url: "https://www.nbcnews.com/meet-the-press/transcripts/meet-press-december-20-2026-rcna615410", date: "2026-12-20" } },
  { name: "Margaret Brennan", outlet: "cbs", role: { title: "Moderator", program: "Face the Nation", url: "https://www.cbsnews.com/team/margaret-brennan/" }, evidence: { title: "Full transcript of \"Face the Nation with Margaret Brennan,\" Dec. 20, 2026", url: "https://www.cbsnews.com/news/face-the-nation-full-transcript-12-20-2026/", date: "2026-12-20" } },
  { name: "Jonathan Karl", outlet: "abc", role: { title: "Chief Washington correspondent and co-anchor", program: "This Week", url: "https://abcnews.com/author/jonathan_karl" }, evidence: { title: "USTR Greer defends Trump admin's tariff policy: 'We're seeing really good results'", url: "https://abcnews.com/video/138884240/", date: "2026-12-13" } },
  { name: "Shannon Bream", outlet: "fox", role: { title: "Anchor and chief legal correspondent", program: "Fox News Sunday", url: "https://www.foxnews.com/person/b/shannon-bream" }, evidence: { title: "Coming up on 'Fox News Sunday': December 20, 2026", url: "https://www.foxnews.com/video/6409939603112", date: "2026-12-19" } },
  { name: "Dana Bash", outlet: "cnn", role: { title: "Anchor and chief political correspondent", program: "Inside Politics; State of the Union", url: "https://www.cnn.com/profiles/dana-bash-profile" }, evidence: { title: "State of the Union transcript: interview with Rep. Nancy Pelosi", url: "https://transcripts.cnn.com/show/sotu/date/2026-12-13/segment/01", date: "2026-12-13" } },
  { name: "Jake Tapper", outlet: "cnn", role: { title: "Anchor and chief Washington correspondent", program: "The Lead", url: "https://www.cnn.com/profiles/jake-tapper-profile" }, evidence: { title: "State of the Union transcript: interview with Rep. Mike Johnson", url: "https://transcripts.cnn.com/show/sotu/date/2026-12-20/segment/01", date: "2026-12-20" } },
  { name: "Amna Nawaz", outlet: "pbs", role: { title: "Co-anchor and co-managing editor", program: "PBS News Hour", url: "https://www.pbs.org/newshour/author/amna-nawaz" }, evidence: { title: "Amy Walter and Jasmine Wright on Johnson's record as Speaker", url: "https://www.pbs.org/newshour/show/amy-walter-and-jasmine-wright-on-johnsons-record-as-speaker", date: "2026-12-21" } },
  { name: "Geoff Bennett", outlet: "pbs", role: { title: "Co-anchor and co-managing editor", program: "PBS News Hour", url: "https://www.pbs.org/newshour/author/geoff-bennett" }, evidence: { title: "Brooks and Atkins Stohr on the generational shift in politics", url: "https://www.pbs.org/newshour/show/brooks-and-atkins-stohr-on-the-generational-shift-in-politics", date: "2026-12-11" } },
  { name: "Lisa Desjardins", outlet: "pbs", role: { title: "Correspondent, U.S. Capitol", program: "PBS News Hour", url: "https://www.pbs.org/newshour/author/lisa-desjardins" }, evidence: { title: "Congress races to avert government shutdown as Friday deadline looms", url: "https://www.pbs.org/newshour/show/congress-races-to-avert-government-shutdown-as-friday-deadline-looms", date: "2026-12-10" } },
  { name: "Liz Landers", outlet: "pbs", role: { title: "Correspondent, White House", program: "PBS News Hour", url: "https://www.pbs.org/newshour/author/liz-landers" }, evidence: { title: "Congress pushes back against Trump, overriding his Epstein files veto", url: "https://www.pbs.org/newshour/show/congress-pushes-back-against-trump-overriding-his-epstein-files-veto", date: "2026-12-17" } },
  { name: "Nick Schifrin", outlet: "pbs", role: { title: "Foreign affairs and defense correspondent", program: "PBS News Hour; Compass Points", url: "https://www.pbs.org/newshour/author/nick-schifrin" }, evidence: { title: "Brooks and Capehart on Trump's new tariffs, Nvidia's future and Democratic leadership", url: "https://www.pbs.org/newshour/show/brooks-and-capehart-on-trumps-new-tariffs-nvidias-future-and-democratic-leadership", date: "2026-11-27" } },
  { name: "Stephanie Sy", outlet: "pbs", role: { title: "Correspondent", program: "PBS News Hour", url: "https://www.pbs.org/newshour/author/stephanie-sy" }, evidence: { title: "Supreme Court to weigh whether AR-15 bans violate Second Amendment", url: "https://www.pbs.org/newshour/show/supreme-court-to-weigh-whether-ar-15-bans-violate-second-amendment", date: "2026-12-01" } },
  { name: "Steve Inskeep", outlet: "npr", role: { title: "Host", program: "Morning Edition; Up First", url: "https://www.npr.org/people/4080709/steve-inskeep" }, evidence: { title: "Troy Jackson on the ambitious agenda lawmakers are bringing to the new Congress", url: "https://www.npr.org/2026/12/23/nx-s1-6087889/troy-jackson-on-the-ambitious-agenda-lawmakers-are-bringing-to-the-new-congress", date: "2026-12-23" } },
  { name: "Leila Fadel", outlet: "npr", role: { title: "Host", program: "Morning Edition; Up First", url: "https://www.npr.org/people/158988722/leila-fadel" }, evidence: { title: "Rep. Rick Larsen on whether Democrats can stop Trump's plan to sell Red Cross HQ", url: "https://www.npr.org/2026/12/23/nx-s1-6088890/rep-rick-larsen-on-whether-democrats-can-stop-trumps-plan-to-sell-red-cross-hq", date: "2026-12-23" } },
  { name: "Michel Martin", outlet: "npr", role: { title: "Host", program: "Morning Edition", url: "https://www.npr.org/people/5201175/michel-martin" }, evidence: { title: "Former U.S. trade official discusses Lutnick's role in Nvidia and export controls", url: "https://www.npr.org/2026/12/17/nx-s1-6081313/former-u-s-trade-official-discusses-lutnicks-role-in-nvidia-and-export-controls", date: "2026-12-17" } },
  { name: "Ayesha Rascoe", outlet: "npr", role: { title: "Host", program: "Weekend Edition Sunday", url: "https://www.npr.org/people/599484393/ayesha-rascoe" }, evidence: { title: "Politics chat: Republicans break with Trump on the Epstein files", url: "https://www.npr.org/2026/12/20/nx-s1-6085578/politics-chat-republicans-break-with-trump-on-the-epstein-files", date: "2026-12-20" } },
  { name: "Nina Totenberg", outlet: "npr", role: { title: "Legal affairs correspondent", url: "https://www.npr.org/people/2101289/nina-totenberg" }, evidence: { title: "Supreme Court to hear DOJ's appeal on E. Jean Carroll's case", url: "https://www.npr.org/2026/12/17/nx-s1-6081635/supreme-court-to-hear-dojs-appeal-on-e-jean-carrolls-case", date: "2026-12-17" } },
  { name: "Quil Lawrence", outlet: "npr", role: { title: "Correspondent covering national security, climate and veterans", url: "https://www.npr.org/people/105678418/quil-lawrence" }, evidence: { title: "Veterans await vote on benefits bill", url: "https://www.npr.org/2026/12/16/nx-s1-6078225/veterans-await-vote-on-benefits-bill", date: "2026-12-16" } },
  { name: "Terry Gerton", outlet: "fnn", role: { title: "Host", program: "Federal Drive", url: "https://federalnewsnetwork.com/news-team/" }, evidence: { title: "Section 702 can sweep up Americans' private messages, leading to a fight over safeguards", url: "https://federalnewsnetwork.com/intelligence-community/2026/12/section-702-can-sweep-up-americans-private-messages-leading-to-a-fight-over-safeguards/", date: "2026-12-23" } },
];

// ── Reading a byline ────────────────────────────────────────────────────────

const WIRES: Record<string, OutletKey> = { "associated press": "ap", "the associated press": "ap", ap: "ap", reuters: "reuters" };
/** Newsrooms whose stories others republish. We hold no feed or checked contact page for them. */
const PARTNER = /^(?:the\s|at the\s|propublica$|politifact$|kff\b|stateline$|cronkite news$)/i;
const GENERIC = /\b(?:staff|editors?|news|press|times|team|contributors?|commentators?|roll call|services?|reports?|media|desk|university|cent(?:er|re)|office|committee|institute|association|council|department)\b/i;
/** Credited on stories, but not as the reporter: a cartoonist, photographers, a feed's own login. */
const NOT_REPORTERS = new Set(["r.j. matson", "bill clark", "tom williams", "dev ap"]);
/** "GENE JOHNSON" is how one feed sends it, not how it's written. */
const fixCaps = (s: string) => (s === s.toUpperCase() ? s.split(" ").map((w) => (w.length > 2 && !/^[IVX.]+$/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w)).join(" ") : s);
/** A byline with one of these is an official's own essay, not a reporter's story. */
const OFFICIAL = /(?:^|[,;&]\s*|\band\s+)(?:Rep|Reps|Sen|Sens|Gov|Gen|Adm|Amb|Secretary|Senator|Congress(?:man|woman))\b\.?\s/i;
const PARTICLE = /^(?:van|von|der|den|de|del|della|di|da|dos|du|la|le|bin|al|el|ibn|ter|ten)$/;

// Built with RegExp because the compile target predates the "u" flag in literals.
const NAME_WORD = new RegExp("^\\p{Lu}[\\p{L}\\p{M}.'\u2019-]*$", "u");

function isPersonName(s: string): boolean {
  const words = s.split(" ");
  if (words.length < 2 || words.length > 5 || GENERIC.test(s) || NOT_REPORTERS.has(s.toLowerCase())) return false;
  return NAME_WORD.test(words[0]) && NAME_WORD.test(words[words.length - 1]) && words.every((w) => NAME_WORD.test(w) || PARTICLE.test(w));
}

/** "By Ann Lee and Bo Diaz, Reuters" → both names, and the wire they work for. Opinion writers are left out. */
export function readByline(raw: string | null | undefined): { names: string[]; wire: OutletKey | null } {
  const none = { names: [], wire: null };
  const text = (raw ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().replace(/^by\s+/i, "");
  if (!text || text.length > 200 || /\b(?:opinion|guest|contributors?|commentators?|columnists?)\b/i.test(text) || OFFICIAL.test(text)) return none;
  const parts = text.split(/\s*(?:,|;|\||&|\band\b)\s*/).map((p) => p.trim()).filter(Boolean);
  let wire: OutletKey | null = null;
  const names: string[] = [];
  for (const p of parts) {
    const w = WIRES[p.toLowerCase()];
    if (w) wire = w;
    else if (PARTNER.test(p)) return none;
    else if (isPersonName(p) && !names.includes(fixCaps(p))) names.push(fixCaps(p));
  }
  return { names, wire };
}

const FEEDS = (Object.keys(OUTLETS) as OutletKey[]).filter((k) => OUTLETS[k].sources);
export const MEDIA_SOURCES = FEEDS.flatMap((k) => OUTLETS[k].sources!);

/** Not reporting: opinion, sponsored posts and republished releases. */
const NOT_REPORTING = /\/(?:opinions?|[\w-]*commentary|sponsored[\w-]*|partner[\w-]*|federal-insights|press-releases?|obituar(?:y|ies))(?:\/|$)/i;

/** The outlet a saved story really belongs to, or null if its link isn't on that outlet's own site. */
export function storyOutlet(source: string | null, url: string | null): { key: OutletKey; path: string[] } | null {
  const key = FEEDS.find((k) => OUTLETS[k].sources!.includes(source ?? ""));
  if (!key || !url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!/^https?:$/.test(u.protocol) || host !== OUTLETS[key].host || NOT_REPORTING.test(u.pathname)) return null;
  return { key, path: u.pathname.split("/").filter(Boolean) };
}

const SECTION_NAMES: Record<string, string> = { healthcare: "Health care", "defense-main": "Defense", "technology-main": "Technology", "it-modernization": "IT modernization", techwatch: "Technology", contractsawards: "Contracts and awards", "open-datatransparency": "Open data and transparency", "workforce-rightsgovernance": "Workforce rights and governance", "defense-national-security": "Defense and national security", tsp: "Thrift Savings Plan", "asia-pacific": "Asia Pacific", "mideast-africa": "Middle East and Africa", "the-americas": "The Americas", "cio-news": "CIO news", "energy-environment": "Energy and environment", "pay-benefits": "Pay and benefits", "pentagon-congress": "Pentagon and Congress", "state-watch": "States", "court-battles": "Courts", house: "House", senate: "Senate", congress: "Congress", pentagon: "Pentagon", army: "Army", navy: "Navy" };
const HAS_SECTIONS: OutletKey[] = ["hill", "military", "defense", "fnn", "pbs"];
const NOT_A_SECTION = new Set("news homenews video videos video-clips show live-updates uncategorized breaking-news federal-newscast recap latest newshour digital-show-dailies fed-thread terry-gerton people blogs analysis newsletters blog-briefing-room policy regulation in-the-know global politics nation".split(" "));

/** The outlet's own section for a story, from its web address. Null where the address doesn't say. */
export function storySection(key: OutletKey, path: string[]): string | null {
  if (!HAS_SECTIONS.includes(key)) return null;
  // The last part is the story itself; dates and numbers aren't sections.
  const slug = path.slice(0, -1).slice(0, 2).filter((p) => !/^\d/.test(p) && !NOT_A_SECTION.has(p)).pop()?.replace(/^your-/, "");
  if (!slug || !/^[a-z][a-z-]{2,40}$/.test(slug)) return null;
  return SECTION_NAMES[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, " ");
}

export const onAirStory = (key: OutletKey, path: string[]) => key === "pbs" && path[0] === "newshour" && path[1] === "show";
