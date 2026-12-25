// Strategy Map: an objective in plain words → two or three routes a person can
// compare, each backed by official records or the firm's own contacts.
// Everything here is fixed rules (no model call), shared by the page (which
// screens an objective before sending it) and the server (which screens again).

export type MapIntent = "introduction" | "information" | "event" | "prepare" | "release" | "media";

export const INTENT_LABELS: Record<MapIntent, string> = {
  introduction: "Get an introduction",
  information: "Find information",
  event: "Track an event",
  prepare: "Prepare a meeting or memo",
  release: "Share a public release",
  media: "Find who reports on it",
};

/**
 * found: a record we can show. reference: an official place to look; we did
 * not read it. missing: looked, nothing there. unavailable: the source failed.
 * off: a source this feature may not use.
 */
export type CheckStatus = "found" | "reference" | "missing" | "unavailable" | "off";

export type EvidenceRecord = {
  title: string;
  detail?: string;
  source: string;
  url?: string;
  /** ISO date or date-time; null when the source gives none. */
  date: string | null;
  dateLabel: string;
};

export type MapNode = {
  id: string;
  title: string;
  subtitle: string;
  status: CheckStatus;
  summary: string;
  records: EvidenceRecord[];
};

export type MapRoute = {
  id: "A" | "B" | "C";
  name: string;
  linkLabel: string;
  nodes: [MapNode, MapNode];
  uncertainty: string;
  nextAction: string;
};

/** A congressional office with its published contact channels. No staff are named. */
export type OfficeContact = {
  /** The member's public Bioguide ID. */
  id: string;
  /** "Rep. Jane Doe (R-IL)" */
  name: string;
  /** Why this office is listed: its committee role, or the bill it sponsored. */
  role: string;
  phone: string | null;
  website: string | null;
  /** The office's own contact form, when the Senate directory gives one. */
  contactPage: string | null;
  /** Where the role and the contact details were read, with dates. */
  sources: EvidenceRecord[];
};

export type OfficeList = {
  offices: OfficeContact[];
  /** The committees that cover the topic. Shown with or without names. */
  committees: { name: string; site: string; phone: string | null }[];
  /** How these offices were chosen. */
  basis: string;
  notes: string[];
};

export type StrategyMap = {
  objective: string;
  /** "casework" is built in the browser (shared/casework.ts) and never saved. */
  intent: MapIntent | "casework";
  topic: string;
  workspace: { name: string; firmClientId: string | null };
  start: MapNode;
  goal: MapNode;
  routes: MapRoute[];
  /** Offices to contact, for goals that involve one. */
  contacts?: OfficeList;
  /** Things the objective asked for that this feature does not do. */
  limits: string[];
  /** Words to open the Media Directory on. For a bill number alone, words from the bill's title. */
  mediaTopic?: string;
  /** Who has reported on the topic, beside the other kinds of map. Never part of a saved route. */
  reporters?: { status: "found" | "missing" | "unavailable"; total: number; records: EvidenceRecord[] };
  checkedAt: string;
};

export const OBJECTIVE_MIN = 8;
export const OBJECTIVE_MAX = 400;

// ── Public information only ─────────────────────────────────────────────────
// Catches markings and the plainest operational details. It cannot recognise
// every sensitive sentence, so the page also says what not to enter.

const MARKINGS: RegExp[] = [
  /\bcui\b/i,
  /\bc\.\s?u\.\s?i\b/i,
  /\bcontrolled\s+unclassified\b/i,
  /\bfouo\b/i,
  /\bfor\s+official\s+use\s+only\b/i,
  /\blaw\s+enforcement\s+sensitive\b/i,
  /\bnoforn\b/i,
  /\brel\s+to\s+usa\b/i,
  /\btop\s+secret\b/i,
  /\bts\s*\/+\s*sci\b/i,
  /\bsensitive\s+compartmented\b/i,
  /\b(?:secret|confidential)\s*\/\//i,
  /\bSECRET\b(?!\s+SERVICE)/,
  /\bCONFIDENTIAL\b/,
  /(?<!non-)(?<!non )\bclassified\b(?!\s+ads?\b)/i,
  /(?:^|\s)\((?:TS|S|C|U)(?:\/\/[A-Z/ ,-]+)?\)/,
];

const OPERATIONAL: RegExp[] = [
  /\b\d{1,2}[C-HJ-NP-X]\s?[A-HJ-NP-Z]{2}\s?\d{2,5}\s?\d{2,5}\b/, // MGRS grid
  /-?\d{1,2}\.\d{3,}\s*[,/ ]\s*-?\d{1,3}\.\d{3,}/, // latitude, longitude
  /\bgrid\s+(?:coordinates?|reference)\b/i,
  /\b(?:troop|unit|ship|vessel|aircraft|force|convoy)s?['’]?\s+(?:movements?|locations?|positions?|itinerar(?:y|ies))\b/i,
  /\b(?:deployment|redeployment)\s+(?:dates?|schedules?|orders?|timelines?|locations?|windows?)\b/i,
  /\b(?:movement|warning|fragmentary|operations?)\s+orders?\b/i,
  /\b(?:opord|oplan|conplan|fragord|conops?)\b/i,
  /\b(?:order\s+of\s+battle|patrol\s+(?:routes?|schedules?)|convoy\s+routes?|call\s?signs?|target\s+(?:lists?|packages?|coordinates?))\b/i,
  /\bforce\s+protection\s+(?:levels?|conditions?|measures?|plans?)\b/i,
  /\bunannounced\s+(?:deployment|operation|exercise|movement)s?\b/i,
];

const UNRELEASED =
  /\b(?:embargoed|pre-?decisional|deliberative\s+draft|unreleased|not\s+yet\s+(?:been\s+)?(?:released|public|cleared|approved\s+for\s+release)|not\s+cleared\s+for\s+(?:public\s+)?release|draft\s+(?:press\s+|news\s+)?release)\b/i;

// Social Security, DoD ID, VA file, USCIS receipt and "claim no. 123456" styles.
// Public references stay allowed: "EPA docket no. 2026-1234", "SEC File No. S7-12-22".
const PERSONAL_ID =
  /\b\d{3}-\d{2}-\d{4}\b|(?<![\d.-])\d{9}(?![\d-])|\bDoD\s?ID\b|\bc-?\d{7,9}\b|\b[a-z]{3}\d{10}\b|\b(?:claim|case|(?<!\b(?:sec|public|comment|rulemaking|regulatory)\s)file|(?:my|his|her|their|[a-z]+['’]s|appeals?|court|board|bva|personal|private|individual|claims?|case|hearing|disability|benefits?)\s+docket|receipt|appeal|alien|policy|account)\s*(?:numbers?|nos?\.?|id|#)\s*(?:is|:)?\s*[a-z]{0,4}-?\d[\d-]{3,}/i;

/** Why this text must not be sent or stored, or null when it may be. Never quotes the text. */
export function screenObjective(raw: string): string | null {
  // NFKC folds look-alike letters; zero-width characters would split a word.
  const text = raw.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "");
  const tail = "Nothing was sent or saved. Remove it and describe the goal using public information only.";
  if (MARKINGS.some((re) => re.test(text))) return `This reads like it carries a classified or CUI marking. ${tail}`;
  if (OPERATIONAL.some((re) => re.test(text))) return `This reads like it includes operational details. ${tail}`;
  if (UNRELEASED.test(text)) return `This reads like material that hasn't been released yet. ${tail}`;
  if (PERSONAL_ID.test(text)) return `This includes what looks like a personal ID or claim number. ${tail}`;
  return null;
}

// ── Reading the objective ───────────────────────────────────────────────────

const MEDIA_PEOPLE = "(?:reporters?|journalists?|correspondents?|(?:news|tv|television|radio|broadcast) (?:anchors?|hosts?)|anchors|broadcasters|(?:media|press|newsroom) contacts?|bylines?)";
/** "Who covers the cost of…" asks who pays, not who reports. */
const NOT_PAYING = "(?!.{0,24}\\bcover(?:s|ed|ing)? (?:(?:the|these|those|any|its|their|full|total|extra|remaining|added) ){0,3}(?:costs?|expenses?|premiums?|fees?|co-?pays?|deductibles?|shortfall|price|tab)\\b)";
const MEDIA_ASK = new RegExp(`\\b${MEDIA_PEOPLE}\\b|\\bwho${NOT_PAYING}(?:'s| is| has|'ve| have)? (?:been )?(?:reports?|reported|reporting|covers?|covered|covering|writes?|writing|written) (?:on|about|\\w+)`, "i");
const MEDIA_WORDS = new RegExp(`\\b(?:${MEDIA_PEOPLE}|reports?|reported|reporting|covers|covered|covering|cover|writes?|writing|written|coverage(?= (?:of|on|about)\\b)|broadcast(?= (?:journalists?|reporters?|news|media))|news outlets?)\\b`, "gi");

/** "Who should we contact in the media", "the best contact for press coverage": the press, not Congress. */
const MEDIA_REACH = /\b(?:contact|call|ask|approach)\b.{0,12}\b(?:in|at|for)\s+(?:the\s+)?(?:(?:local|national|news|tv|trade)\s+)?(?:media|press|news(?:papers?|rooms?)?|outlets?)\b(?!\s+(?:office|secretary|team|staff|release|bill|act)\b)/i;

/** Asking to be shown reporters, not just mentioning them ("a memo for reporters"). */
const MEDIA_FIND = new RegExp(
  `\\b(?:which|what|find|list|identify|show|need|get|looking for)\\s+(?:(?:me|us|of|the|any|some|all|national|local|tv|television|news)\\s+){0,3}${MEDIA_PEOPLE}\\b|(?<!\\b(?:for|to|with|brief|tell)\\s+(?:the\\s+)?)\\b${MEDIA_PEOPLE}\\s+(?:who |that )?(?:have )?(?:cover|report|writ)|\\bwho${NOT_PAYING}(?:'s| is| has|'ve| have)? (?:been )?(?:reports?|reported|reporting|covers?|covered|covering) (?:on|about|\\w+)`,
  "i",
);

/** The request itself, up to "about": what follows is its subject ("credit reports", "reporters' access"). */
const splitRequest = (text: string): [string, string] => {
  const m = text.match(/\b(?:about|regarding|concerning)\b/i);
  return m ? [text.slice(0, m.index! + m[0].length), text.slice(m.index! + m[0].length)] : [text, ""];
};

export function readIntent(text: string): MapIntent {
  const t = text.toLowerCase();
  if (MEDIA_FIND.test(t)) return "media";
  if (/\b(prepare|prep|memo|background(?:er)?|talking points|briefing (?:book|paper|note)|research for)\b/.test(t)) return "prepare";
  if (/\b((?:press|news|public|media) (?:release|statement|announcement|advisory)s?|published (?:release|statement|announcement|report))\b/.test(t)) return "release";
  if (MEDIA_ASK.test(splitRequest(t)[0]) || MEDIA_REACH.test(splitRequest(t)[0])) return "media";
  // "Get me introduced to Sen. Smith" is a request; "bills introduced to help veterans" is not.
  if (/\b(?:get(?:ting)? (?:me |us )?|(?:want|like|need|hope|hoping|ask(?:ing)?) to be )introduced to\b|\bintroduced to (?:sen|rep|senator|representative|congress(?:man|woman|member))\b/.test(t)) return "introduction";
  if (/\b(introduc(?:tions?|tory|ing|es?(?! (?:a |an |the |new )?(?:bill|act|legislation|resolution)))|meet(?:ing)?s? with|(?:request|get|set up|schedule|arrange) (?:a |an |the )?(?:\w+ )?(?:meeting|call|intro)|reach(?: out)?|connect(?:ion)? (?:with|to)|get in front of|talk (?:to|with)|warm path)\b/.test(t)) return "introduction";
  // "Which offices are working on…" asks for people in Congress, not for a bill's status.
  if (/\bwhich\b.{0,24}\b(?:offices?|members?|lawmakers?|senators?|representatives?|sponsors?)\b|\bwhat\b.{0,24}\b(?:offices|members|lawmakers|senators|representatives|sponsors)\b(?! of the public)|\bwho\b.{0,24}\b(?:sponsor(?:s|ed|ing)?|introduced|in congress)\b/.test(t)) return "introduction";
  // So does "find the right congressional offices for…" or "who should we contact about…".
  if (/\b(?:find|identify|list|show|get|need)\b.{0,40}\b(?:congressional|house|senate|members?['\u2019]?|committee|right|relevant|interested)\s+(?:offices?\b(?! buildings?)|contacts\b)|\b(?:right|best)\s+contact\b|\bwhom?\b.{0,16}\b(?:contact|call|ask|approach)\b/.test(t)) return "introduction";
  if (/\b(hearings?|markups?|events?|calendar|scheduled?|when (?:is|will|does))\b/.test(t)) return "event";
  return "information";
}

/** Requests this feature does not carry out. */
export function limitsFor(text: string): string[] {
  const out: string[] = [];
  if (/\b(?:on my behalf|for me automatically|automatically (?:email|call|send|contact)|auto-?(?:email|send)|(?:email|message|text|call|dm)s? (?:them|him|her|everyone|all|the|every|each)\b)/i.test(text))
    out.push("We don't contact anyone for you. Each route ends with a step you take yourself.");
  if (/\bwho(?:'s| is| will be| will)?\b.{0,40}\b(?:attend|there|going)|\b(?:will|likely to)\b.{0,60}\battend/i.test(text))
    out.push("We don't predict who will attend. Official listings only show what a committee has published.");
  if (/\b(?:home address|personal (?:phone|cell|email|life|details)|famil(?:y|ies) of|spouse|social media accounts?|profile (?:of|on))\b/i.test(text))
    out.push("We don't build profiles of people or look up personal details.");
  return out;
}

const NOISE = new Set(
  `also any anything been being changed changes current currently doing done every going happened happening happens introduced latest lawmaker lawmakers looking many more most much other others passed pending recent recently some something sponsor sponsored sponsoring sponsors than then very were whether working works a about access act affecting after all an and any are arrange as ask at available be before being best bill bills boss brief briefing by call calendar can chief client clients command committee committees concerning congress congressional congressman congresswoman connect connected contact contacts could date dates deputy did discuss do does event events find firm for from get give goal has have hearing hearings help her him his hold house how i in info information interested into introduce introduction introductory is issue issues it its know law leadership learn legislation legislative legislator like lobby look make map markup markups me media meet meeting meetings member members memo milestone my near need new news next now of office offices official officially on open or our out outcome path people person plan please point points policy prepare press public publicly publish published reach regarding relationship release releases rep representative representatives request research right route rule scheduled schedule scheduler secure see sen senate senator senators set share should show staff staffer staffers statement status step steps strategy submit soon support talk talking team tell that the their them there these they this through to today tomorrow track understand up upcoming update us vote want was we week what whats when where which who whos will with work would year you your`.split(
    /\s+/,
  ),
);
/** Words too common to match on by themselves. */
const WEAK = new Set("access administration agency benefits care department federal funding government national program programs reform services service state states system systems".split(" "));

const BILL_REF = /\b(H\.?\s?R\.?|S\.|S(?=\d)|H\.\s?J\.\s?Res\.|S\.\s?J\.\s?Res\.|H\.\s?Con\.\s?Res\.|S\.\s?Con\.\s?Res\.|H\.\s?Res\.|S\.\s?Res\.)\s*(\d{1,5})\b/i;

/** "H.R. 1234" → "HR1234", the form the bill search looks up directly. */
export function billRef(text: string): string | null {
  const m = text.match(BILL_REF);
  return m ? `${m[1].replace(/[.\s]/g, "").toUpperCase()}${m[2]}` : null;
}

// Built with RegExp because the compile target predates the "u" flag in literals.
const TOPIC_WORD = new RegExp("[\\p{L}\\p{N}][\\p{L}\\p{N}-]*", "gu");
const TOKEN = new RegExp("[\\p{L}\\p{N}]+", "gu");

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The subject of the objective, as plain words: the only part sent to
 * Congress.gov and GovInfo. `privateNames` (the firm, its clients, its
 * contacts, and any member named) are taken out first, and only then the words
 * about reporting: the other way round, "Acme Reports" would leave "Acme" behind.
 */
export function readTopic(text: string, privateNames: string[] = [], dropMediaWords = false): string[] {
  const plain = (s: string) => s.replace(/[\u2018\u2019]/g, "'").trim();
  let t = plain(text).replace(BILL_REF, " ");
  for (const name of [...privateNames].sort((a, b) => b.length - a.length)) {
    // Extra spaces, or a hyphen for a space, must not let a name through.
    const parts = plain(name).split(/[\s-]+/).filter(Boolean).map(escapeRe);
    if (plain(name).length >= 2) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${parts.join("[\\s-]+")}(?![\\p{L}\\p{N}])`, "giu"), " ");
  }
  // "Which reporters cover rural broadband" → rural broadband.
  if (dropMediaWords && (MEDIA_ASK.test(text) || MEDIA_REACH.test(text))) {
    const [request, subject] = splitRequest(t);
    t = request.replace(MEDIA_WORDS, " ") + (MEDIA_FIND.test(subject) ? subject.replace(MEDIA_WORDS, " ") : subject);
  }
  const wordsOf = (s: string) => {
    const seen = new Set<string>();
    return (s.match(TOPIC_WORD) ?? []).filter((w) => {
      const k = w.toLowerCase();
      if (NOISE.has(k) || seen.has(k) || (w.length < 3 && w !== w.toUpperCase()) || /^\d+$/.test(w) || w.length < 2) return false;
      seen.add(k);
      return true;
    });
  };
  const after = t.match(/\b(?:about|regarding|concerning)\s+(.+)$/i)?.[1];
  const focused = after ? wordsOf(after) : [];
  return (focused.length ? focused : wordsOf(t)).slice(0, 6);
}

/** Same subject, different word. Kept short: each entry has to be true everywhere it is used. */
const SAME = new Map([["homelessness", "homeless"], ["unhoused", "homeless"]]);

const stem = (w: string) => {
  const k = SAME.get(w.toLowerCase()) ?? w.toLowerCase();
  if (k.length > 4 && k.endsWith("ies")) return `${k.slice(0, -3)}y`;
  return k.length > 3 && k.endsWith("s") && !k.endsWith("ss") ? k.slice(0, -1) : k;
};

function topicHits(topic: string[], text: string): { hits: number; total: number } {
  // Split like the text is, so "mental-health" matches "Mental Health".
  const words = Array.from(new Set(strongWords(topic).flatMap((w) => w.match(TOKEN) ?? []).map(stem)));
  // "Tim Kaine, D-Va." is Virginia. The department is always written "VA".
  const tokens = (text.replace(/\bVa\b/g, " ").match(TOKEN) ?? []).map(stem);
  const hits = words.filter((w) => tokens.some((t) => t === w || (w.length >= 5 && t.startsWith(w)))).length;
  return { hits, total: words.length };
}

/**
 * Does this text cover the topic? All of one or two key words, most of three
 * or more. `any`: one is enough, for text as short as an organization's name.
 */
export function matchesTopic(topic: string[], text: string, any = false): boolean {
  const { hits, total } = topicHits(topic, text);
  return total > 0 && hits >= (any ? 1 : total <= 2 ? total : Math.ceil(total * 0.6));
}

/** How much of the topic a text covers, from 0 to 1. */
export function topicShare(topic: string[], text: string): number {
  const { hits, total } = topicHits(topic, text);
  return total ? hits / total : 0;
}

/**
 * For a headline with a longer summary. The headline has to carry half the
 * subject itself: a long summary can hold the same words about something else.
 */
export const matchesStory = (topic: string[], title: string, summary?: string | null) =>
  topicShare(topic, title) >= 0.5 && matchesTopic(topic, `${title} ${summary ?? ""}`);

/** The words that say what it's about, or all of them when none stands out. */
export const strongWords = (topic: string[]): string[] => {
  const strong = topic.filter((w) => !WEAK.has(w.toLowerCase()));
  return strong.length ? strong : topic;
};

// ── Staff employment history (LegiStorm) ────────────────────────────────────
// Off. The subscription has ended and the right to keep and redisplay the
// saved copy is not confirmed, so the map never reads legistorm_staffers.
// Turning it on takes a code change that meets all three conditions, and even
// then a shared employer is only a possible overlap, never a relationship.

export type StaffHistoryGate = {
  rightsConfirmed: boolean;
  /** YYYY-MM-DD the saved copy was taken; shown beside every use of it. */
  snapshotDate: string | null;
  /** Each person's current role is re-checked against an official directory. */
  officialRoleCheck: boolean;
};

export const STAFF_HISTORY: StaffHistoryGate = { rightsConfirmed: false, snapshotDate: null, officialRoleCheck: false };

export const staffHistoryAllowed = (gate: StaffHistoryGate = STAFF_HISTORY) =>
  gate.rightsConfirmed && gate.officialRoleCheck && /^\d{4}-\d{2}-\d{2}$/.test(gate.snapshotDate ?? "");

// ── Saving a route ──────────────────────────────────────────────────────────

/** Only a route with something behind it can go on the pipeline. */
export const routeEvidence = (route: MapRoute) =>
  route.nodes.flatMap((n) => (n.status === "found" ? n.records : []));

/** Stable id, so the same route isn't added to a strategy twice. */
export function routeKey(map: StrategyMap, route: MapRoute): string {
  const text = [map.workspace.firmClientId ?? "own", map.intent, route.id, map.objective.toLowerCase().replace(/\s+/g, " ").trim()].join("|");
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `map:${route.id}:${h.toString(36)}`;
}

/** Dates as people read them, in Washington time. A bare date has no time zone to shift. */
export function formatEvidenceDate(value: string | null): string | null {
  if (!value) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const d = new Date(dateOnly ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: dateOnly ? "UTC" : "America/New_York" });
}

const mdSafe = (s: string) => s.replace(/\s+/g, " ").replace(/[\[\]*_`<>]/g, "").trim();

/** The card's notes: what was found, with sources and dates, and what wasn't. */
export function routeNotes(map: StrategyMap, route: MapRoute): string {
  const lines = [`**Objective:** ${mdSafe(map.objective)}`, "", `**Route ${route.id}: ${route.name}** (possible, not confirmed)`, ""];
  for (const n of route.nodes) {
    lines.push(`**${n.title}:** ${n.summary}`);
    for (const r of n.records) {
      const when = formatEvidenceDate(r.date);
      const title = r.url && /^https:\/\//.test(r.url) ? `[${mdSafe(r.title)}](${r.url.replace(/[()\s]/g, encodeURIComponent)})` : mdSafe(r.title);
      lines.push(`- ${title}${r.detail ? ` (${mdSafe(r.detail)})` : ""}. ${r.source}${when ? `, ${r.dateLabel.toLowerCase()} ${when}` : ", no date given"}`);
    }
    lines.push("");
  }
  lines.push(`**Not confirmed:** ${route.uncertainty}`, "", `**Next action:** ${route.nextAction}`, "", `Checked ${formatEvidenceDate(map.checkedAt)}.`);
  return lines.join("\n");
}
