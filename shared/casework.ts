// Casework: one person's problem with a federal agency (a VA claim, a passport,
// a tax refund). Congressional offices do this for their own constituents, so
// the useful answer is "which office is yours", not an introduction.
//
// Privacy: the objective is read in the browser and never sent. Only a state
// (and, if the person picks one, a House member) goes to our server. A ZIP code
// is turned into a state in the browser and isn't sent either.
import { billRef, type EvidenceRecord, type MapNode, type MapRoute, type StrategyMap } from "./strategy-map";

// ── Is this one person's case? ──────────────────────────────────────────────

const ADJ = "(?:own|va|v\\.a\\.|veterans?['’]?s?['’]?|disability|service[- ]connected|social security|ssdi|ssi|medicare|medicaid|immigration|citizenship|naturalization|passport|visa|asylum|tax|irs|fema|disaster|federal|military|army|navy|air force|marine|retirement|pension|survivors?|benefits?|compensation|education|health ?care|home loan|student loan|workers['’]? comp(?:ensation)?|pending|denied|delayed|late|ongoing|open|first|new|old|personal|individual)";
const THING = "(?:claim|appeal|application|case|petition|passport|visa|green card|refund|pension|back ?pay|disability rating|benefits (?:claim|decision|check|payment)s?|disability benefits|military records|service records|dd[- ]?214|discharge upgrade)";
const KIN = "(?:husband|wife|spouse|partner|son|daughter|child|mother|mom|father|dad|parents?|brother|sister|grandmother|grandfather|uncle|aunt|friend|neighbou?r|client|constituent|employee|member)";
const ONE_PERSON = `(?:my|his|her|(?:my|our|a|an|the|this|one)\\s+(?:(?:elderly|late|disabled|older)\\s+)?(?:${KIN}|veteran|widow|widower|retiree|service ?member|person|individual)['’]s)`;
const AGENCY = "(?:the\\s+)?(?:va|v\\.a\\.?|veterans affairs|department of veterans affairs|social security(?: administration)?|ssa|irs|uscis|immigration|passport (?:office|agency)|state department|medicare|fema|opm|army|navy|national archives|federal agency)";
const ANY = "(?:(?!about\\b|on\\b|for\\b|to\\b|with\\b|and\\b|who\\b|that\\b)[\\w'’.-]+\\s+){0,4}";
const re = (s: string) => new RegExp(s, "i");

/** Unmistakably somebody's own case, whatever else the sentence says. */
const PERSONAL: RegExp[] = [
  re(`\\b${ONE_PERSON}\\s+${ANY}${THING}\\b`),
  re(`\\b(?:my|his|her)\\s+(?:${ADJ}\\s+){1,4}(?:claims|appeals|applications|benefits)\\b`),
  re(`\\b(?:denied|rejected|delayed|cut off|lost|closed|ignored)\\s+(?:my|his|her|${ONE_PERSON})\\b`),
  re(`\\b(?:va|v\\.a\\.|social security|ssa|irs|uscis|fema)\\s+(?:has\\s+|have\\s+)?(?:denied|rejected|ignored|won['’]?t (?:answer|respond to|help))\\s+(?:me|us|him|her)\\b`),
];
/** Usually one person's case, unless the sentence is about changing policy. */
const LIKELY: RegExp[] = [
  re(`\\bhelp(?:ing|s)?\\s+(?:me|us|him|her|(?:my|our|a|an|one|this)\\s+(?:${ADJ}\\s+)?(?:${KIN}|veteran|widow|widower|retiree|service ?member|person|individual))\\s+(?:to\\s+)?(?:with|on|get|file|filing|fix|resolve|appeal|win|check on|track|follow up on)\\s+(?:(?:a|an|the|my|his|her|their|our)\\s+)?${ANY}${THING}\\b`),
  re(`\\b(?:help|assistance|trouble|problem|issue|stuck)\\s+(?:with|filing|on)\\s+(?:a|an|the|this|one)\\s+${ANY}${THING}\\b`),
  re(`\\bhelp(?:ing|s)?\\s+(?:me|him|her|(?:my|a|an|one|this)\\s+(?:${KIN}|veteran|person))\\s+(?:with|deal with|get (?:an answer|a response) from|reach|hear back from)\\s+${AGENCY}\\b`),
  re(`\\b(?:a|the|this|one)\\s+(?:${ADJ}\\s+){1,4}${THING}\\s+(?:that\\s+)?(?:was|is|has been|got|keeps getting|is being)\\s+(?:denied|rejected|delayed|stuck|pending|lost|ignored|stalled|taking)\\b`),
  re(`\\b(?:file|filing|appeal|appealing|check(?:ing)? on|check(?:ing)? the status of)\\s+(?:a|an|the|this)\\s+(?:${ADJ}\\s+){1,4}${THING}\\b`),
  re(`\\b(?:waiting (?:on|for)|not heard (?:back )?from|haven['’]?t heard (?:back )?from|no (?:answer|response|reply) from)\\s+${AGENCY}\\b`),
  // "a veteran in Alaska with a disability claim", "our neighbor has a passport application stuck"
  re(`\\b(?:my|our|a|an|one|this)\\s+(?:${ADJ}\\s+)?(?:${KIN}|veteran|widow|widower|retiree|service ?member|person|individual)\\b[^.?!]{0,60}?\\b(?:with|has|have|had|needs|file|filing|get|getting)\\s+(?:a|an|the|his|her|their)\\s+${ANY}${THING}\\b`),
  // "a veteran in Ohio whose VA disability claim is delayed"
  re(`\\b(?:my|our|a|an|one|this)\\s+(?:${ADJ}\\s+)?(?:${KIN}|veteran|widow|widower|retiree|service ?member|person|individual)\\b[^.?!]{0,60}?\\bwhose\\s+${ANY}${THING}\\b(?!\\s+to\\s+fame\\b)`),
  /\b(?:casework|caseworker|constituent (?:services?|help|case))\b/i,
];
const POLICY =
  /\b(?:(?<!gi )bills?|legislat\w+|laws?|acts?|amendments?|polic(?:y|ies)|reforms?|regulations?|rulemaking|(?:proposed|final|interim) rules?|funding|appropriations?|advoca\w+|lobby\w*|hearings?|markups?|grants?|co-?sponsor\w*|testi(?:mony|fy)|backlogs?|moderniz\w+|memo|research|press release|oversight|nationwide|all veterans)\b/i;

/**
 * "Make my case to the committee" is an argument, not somebody's case. "My case
 * for asylum" and "a case for disability benefits" are somebody's case, so they
 * are left in.
 */
const SOUGHT = "(?!\\s+for\\s+(?:an?\\s+|my\\s+|his\\s+|her\\s+|their\\s+)?(?:asylum|citizenship|naturalization|immigration|visa|green card|passport|refund|disability|benefits?|ssdi|ssi|social security|va|v\\.a|medicare|medicaid|compensation|back ?pay|pension)\\b)";
const ARGUMENT = new RegExp(
  `\\b(?:mak\\w+|build\\w*|present\\w*|stat(?:e|ing)|argu\\w+|plead\\w*|put\\w*)\\s+(?:[\\w'’]+\\s+){0,3}case\\b${SOUGHT}` +
    `|(?<!\\b(?:my|his|her|their|\\w+['’]s)\\s+(?:[\\w-]+\\s+){0,2})\\bcase${SOUGHT}\\s+for\\b` +
    "|\\bcase\\s+(?:stud(?:y|ies)|law)\\b",
  "gi",
);

/** True when the words describe one person's case rather than a policy goal. */
export function readsAsCasework(raw: string): boolean {
  const text = raw.normalize("NFKC").replace(/\s+/g, " ").replace(ARGUMENT, " ");
  if (PERSONAL.some((r) => r.test(text))) return true;
  if (POLICY.test(text) || billRef(text)) return false;
  return LIKELY.some((r) => r.test(text));
}

// ── Where the person lives ──────────────────────────────────────────────────

/** Names match Congress.gov's member list. */
export const STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington",
  WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", DC: "District of Columbia", PR: "Puerto Rico", GU: "Guam", VI: "Virgin Islands",
  AS: "American Samoa", MP: "Northern Mariana Islands",
};
/** One House seat for the whole place, so no district to work out. */
export const ONE_SEAT = new Set(["AK", "DE", "ND", "SD", "VT", "WY", "DC", "PR", "GU", "VI", "AS", "MP"]);
/** No senators. */
export const NO_SENATE = new Set(["DC", "PR", "GU", "VI", "AS", "MP"]);

/** A place named in full. Never the abbreviation: "VA" is also Veterans Affairs. */
export function stateFromText(raw: string): string | null {
  let text = ` ${raw.normalize("NFKC").replace(/\s+/g, " ")} `;
  const found = new Set<string>();
  const take = (r: RegExp, code: string | null) => {
    if (!r.test(text)) return;
    if (code) found.add(code);
    text = text.replace(new RegExp(r.source, "gi"), " ");
  };
  take(/\b(?:washington,? d\.?\s?c\.?|district of columbia)(?![a-z])/i, "DC");
  take(/\bwashington state\b|\bstate of washington\b/i, "WA");
  take(/\bwashington\b/i, null); // the city or the state: ask
  take(/\bu\.?s\.? virgin islands\b/i, "VI");
  for (const [code, name] of Object.entries(STATES).sort((a, b) => b[1].length - a[1].length)) take(new RegExp(`\\b${name}\\b`, "i"), code);
  return found.size === 1 ? Array.from(found)[0] : null;
}

// First three digits of a ZIP → state. Source: USPS Publication 65 prefixes.
const ZIP3: [number, number, string][] = [
  [5, 5, "NY"], [6, 7, "PR"], [8, 8, "VI"], [9, 9, "PR"], [10, 27, "MA"], [28, 29, "RI"], [30, 38, "NH"], [39, 49, "ME"], [50, 54, "VT"], [55, 55, "MA"],
  [56, 59, "VT"], [60, 69, "CT"], [70, 89, "NJ"], [100, 149, "NY"], [150, 196, "PA"], [197, 199, "DE"], [200, 200, "DC"], [201, 201, "VA"], [202, 205, "DC"],
  [206, 212, "MD"], [214, 219, "MD"], [220, 246, "VA"], [247, 268, "WV"], [270, 289, "NC"], [290, 299, "SC"], [300, 319, "GA"], [320, 339, "FL"], [341, 342, "FL"],
  [344, 344, "FL"], [346, 347, "FL"], [349, 349, "FL"], [350, 352, "AL"], [354, 369, "AL"], [370, 385, "TN"], [386, 397, "MS"], [398, 399, "GA"], [400, 427, "KY"],
  [430, 459, "OH"], [460, 479, "IN"], [480, 499, "MI"], [500, 516, "IA"], [520, 528, "IA"], [530, 532, "WI"], [534, 535, "WI"], [537, 549, "WI"], [550, 551, "MN"],
  [553, 567, "MN"], [570, 577, "SD"], [580, 588, "ND"], [590, 599, "MT"], [600, 620, "IL"], [622, 629, "IL"], [630, 631, "MO"], [633, 641, "MO"], [644, 658, "MO"],
  [660, 662, "KS"], [664, 679, "KS"], [680, 681, "NE"], [683, 693, "NE"], [700, 701, "LA"], [703, 708, "LA"], [710, 714, "LA"], [716, 729, "AR"], [730, 731, "OK"],
  [733, 733, "TX"], [734, 741, "OK"], [743, 749, "OK"], [750, 770, "TX"], [772, 799, "TX"], [800, 816, "CO"], [820, 831, "WY"], [832, 838, "ID"], [840, 847, "UT"],
  [850, 853, "AZ"], [855, 857, "AZ"], [859, 860, "AZ"], [863, 865, "AZ"], [870, 871, "NM"], [873, 875, "NM"], [877, 884, "NM"], [885, 885, "TX"], [889, 891, "NV"],
  [893, 895, "NV"], [897, 898, "NV"], [900, 908, "CA"], [910, 928, "CA"], [930, 961, "CA"], [967, 968, "HI"], [970, 979, "OR"], [980, 986, "WA"], [988, 994, "WA"],
  [995, 999, "AK"],
];
const ZIP_EXCEPTIONS: Record<string, string> = { "06390": "NY", "83414": "WY", "96799": "AS", "96950": "MP", "96951": "MP", "96952": "MP" };

/** The state a ZIP code belongs to, or why we can't say. Runs in the browser. */
export function stateFromZip(raw: string): { state: string } | { problem: string } {
  const zip = raw.trim().match(/^(\d{5})(?:-\d{4})?$/)?.[1];
  if (!zip) return { problem: "Enter a 5-digit ZIP code, or choose a state." };
  const n = Number(zip.slice(0, 3));
  if ((n >= 90 && n <= 98) || n === 340 || (n >= 962 && n <= 966)) return { problem: "That is a military mail ZIP code. Choose the home state instead." };
  if (zip in ZIP_EXCEPTIONS) return { state: ZIP_EXCEPTIONS[zip] };
  if (Number(zip) >= 96910 && Number(zip) <= 96932) return { state: "GU" };
  const hit = ZIP3.find(([a, b]) => n >= a && n <= b);
  return hit ? { state: hit[2] } : { problem: "We don't recognize that ZIP code. Check it, or choose a state." };
}

// ── Official places to go ───────────────────────────────────────────────────

const page = (title: string, url: string, source: string, detail?: string): EvidenceRecord => ({ title, url, source, detail, date: null, dateLabel: "Official page" });

export const HOUSE_FINDER = page("Find your representative", "https://www.house.gov/representatives/find-your-representative", "House.gov", "Matches a ZIP code to a House district");
export const SENATE_FINDER = page("Contact your senators", "https://www.senate.gov/senators/senators-contact.htm", "Senate.gov", "Every senator's office, by state");

export type CaseAgency = { name: string; status: EvidenceRecord; help: EvidenceRecord; helpTitle: string };
const AGENCIES: { test: RegExp; agency: CaseAgency }[] = [
  {
    test: /\b(?:veterans?|service[- ]connected|v\.a\.|discharge|dd[- ]?214|gi bill)\b/i,
    agency: {
      name: "VA",
      status: page("Check a VA claim, decision review or appeal", "https://www.va.gov/claim-or-appeal-status/", "VA.gov", "Sign in on VA.gov to see the current status"),
      help: page("Get help from an accredited representative", "https://www.va.gov/get-help-from-accredited-representative/", "VA.gov", "Veterans service organizations, attorneys and claims agents VA recognizes"),
      helpTitle: "Accredited help",
    },
  },
  {
    test: /\b(?:immigration|visa|green card|citizenship|naturalization|asylum|uscis)\b/i,
    agency: {
      name: "USCIS",
      status: page("USCIS Contact Center", "https://www.uscis.gov/contactcenter", "USCIS.gov", "Case status and how to ask about a pending case"),
      help: page("All federal agencies, A to Z", "https://www.usa.gov/agency-index", "USA.gov", "Visas issued abroad are handled by the State Department"),
      helpTitle: "Other agencies",
    },
  },
  {
    test: /\b(?:tax|irs|refund)\b/i,
    agency: {
      name: "IRS",
      status: page("Taxpayer Advocate Service", "https://www.irs.gov/taxpayer-advocate", "IRS.gov", "An independent office inside the IRS that helps with unresolved problems"),
      help: page("Contact a local Taxpayer Advocate", "https://www.taxpayeradvocate.irs.gov/contact-us/", "TaxpayerAdvocate.IRS.gov"),
      helpTitle: "Local advocate",
    },
  },
];
const ANY_AGENCY: CaseAgency = {
  name: "the agency",
  status: page("All federal agencies, A to Z", "https://www.usa.gov/agency-index", "USA.gov", "Find the agency's own status and contact page"),
  help: page("Find and contact elected officials", "https://www.usa.gov/elected-officials", "USA.gov"),
  helpTitle: "Elected officials",
};

/** Which agency the case is with, from its plain words. Read in the browser only. */
export const agencyFor = (objective: string): CaseAgency =>
  AGENCIES.find((a) => a.test.test(objective))?.agency ?? (saysVA(objective) ? AGENCIES[0].agency : ANY_AGENCY);

/** "VA" the agency, not "Fairfax, VA", and not when another agency's work is named. */
const saysVA = (s: string) => /(?<!,\s*)\b(?:VA|V\.A)\b/i.test(s) && !/\b(?:passport|social security|ssa|ssdi|ssi|medicare|medicaid|fema)\b/i.test(s);

// ── Offices, as the server returns them ─────────────────────────────────────

export type CaseOffice = {
  id: string;
  /** "Sen. Dana Example" */
  name: string;
  chamber: "Senate" | "House";
  district: number | null;
  profileUrl: string;
  website: string | null;
  /** The office's own "Help with a Federal Agency" page, when its site links one. */
  helpPage: { title: string; url: string; checkedAt: string } | null;
};
export type CaseOffices = {
  state: string;
  senators: CaseOffice[];
  /** Known only when the state has one seat or the person picked their member. */
  house: CaseOffice | null;
  /** The state's House members, to pick from when there is more than one. */
  houseMembers: { id: string; name: string; district: number | null }[];
  /** False when part of the official member list didn't load. */
  complete: boolean;
  /** When the member list was read. */
  checkedAt: string;
};

const n = (id: string, title: string, subtitle: string, status: MapNode["status"], summary: string, records: EvidenceRecord[] = []): MapNode => ({ id, title, subtitle, status, summary, records });
const OUTAGE = "The official member list didn't answer just now, so this isn't a \"nothing found\". Try again in a few minutes, or use the official page here.";

/** The casework routes for a known state. Runs in the browser; nothing here can be saved. */
export function caseworkMap(input: { objective: string; offices: CaseOffices; workspace: StrategyMap["workspace"] }): StrategyMap {
  const { objective, offices } = input;
  const place = STATES[offices.state] ?? offices.state;
  const agency = agencyFor(objective);
  const office = (o: CaseOffice): EvidenceRecord => ({
    title: o.name,
    detail: o.chamber === "Senate" ? `U.S. Senate, ${place}` : `U.S. House, ${place}${o.district ? `, district ${o.district}` : ""}`,
    source: "Congress.gov member list",
    url: o.website ?? o.profileUrl,
    date: offices.checkedAt,
    dateLabel: "Checked",
  });
  const help = (o: CaseOffice): EvidenceRecord =>
    o.helpPage
      ? { title: `${o.name}: ${o.helpPage.title}`, source: "The office's own website", url: o.helpPage.url, date: o.helpPage.checkedAt, dateLabel: "Link checked" }
      : { title: `${o.name}: ${o.website ? "official website" : "official profile"}`, detail: "Look for “Help with a Federal Agency”", source: o.website ? "Listed on Congress.gov" : "Congress.gov", url: o.website ?? o.profileUrl, date: null, dateLabel: "Not read here" };
  const helpNode = (id: string, list: CaseOffice[], finder: EvidenceRecord): MapNode => {
    const linked = list.filter((o) => o.helpPage).length;
    if (list.length === 0) return n(id, "Request help", "On the office's own site", "reference", "Once you know the office, look for “Help with a Federal Agency” on its website.", [finder]);
    return n(
      id,
      "Request help",
      linked === list.length ? "Official request page" : "On the office's own site",
      linked ? "found" : "reference",
      linked === list.length
        ? "The office's own page for help with a federal agency. Its form and privacy release are there."
        : "We couldn't find a direct link for every office. Open the website and look for “Help with a Federal Agency”.",
      list.map(help),
    );
  };

  const count = offices.houseMembers.length;
  const houseNode = offices.house
    ? n("A1", offices.house.name, ONE_SEAT.has(offices.state) ? "Represents all of it" : "The member you chose", "found", ONE_SEAT.has(offices.state) ? `${place} has one House seat, so this is the House office for everyone who lives there.` : "You chose this office. Confirm the address is in its district before you write.", [office(offices.house)])
    : !offices.complete || count === 0
      ? n("A1", "Your House office", offices.complete ? "Confirm on House.gov" : "Source unavailable", offices.complete ? "reference" : "unavailable", offices.complete ? `No current House member is listed for ${place}. The seat may be vacant.` : OUTAGE, [HOUSE_FINDER])
      : n("A1", "Your House office", "Confirm your district", "reference", `${place} has ${count} current House members. A ZIP code can cross district lines, so we don't guess. House.gov can tell you which is yours, then pick it above.`, [HOUSE_FINDER]);

  const house: Omit<MapRoute, "id"> = {
    name: "Your House office",
    linkLabel: "Casework",
    nodes: [houseNode, helpNode("A2", offices.house ? [offices.house] : [], HOUSE_FINDER)],
    uncertainty: "Each office sets its own steps and timing. An office can ask an agency for an answer. It can't decide a case or promise a result.",
    nextAction: offices.house ? "Open the office's help page and follow its steps. It will ask for a signed privacy release before it contacts the agency." : "Confirm the district on House.gov, then choose the member above.",
  };
  const senate: Omit<MapRoute, "id"> = {
    name: "Your senators' offices",
    linkLabel: "Casework",
    nodes: [
      offices.senators.length
        ? n("B1", offices.senators.length === 2 ? "Two Senate offices" : "Senate office", `Represent all of ${place}`, "found", `Senators represent the whole state, so no district is needed.${offices.complete ? "" : " Part of the official list didn't load, so a name may be missing."}`, offices.senators.map(office))
        : n("B1", "Senate offices", offices.complete ? "Confirm on Senate.gov" : "Source unavailable", offices.complete ? "reference" : "unavailable", offices.complete ? "No current senator is listed for this state. Check Senate.gov." : OUTAGE, [SENATE_FINDER]),
      helpNode("B2", offices.senators, SENATE_FINDER),
    ],
    uncertainty: "Each office sets its own steps and timing. An office can ask an agency for an answer. It can't decide a case or promise a result.",
    nextAction: "Choose one office and follow the steps on its help page. It will ask for a signed privacy release before it contacts the agency.",
  };
  const direct: Omit<MapRoute, "id"> = {
    name: agency === ANY_AGENCY ? "Go to the agency directly" : `Go to ${agency.name} directly`,
    linkLabel: "Official pages",
    nodes: [
      n("C1", "Check the status", agency.status.source, "reference", "An official page to check before asking an office to step in. We don't read or see anyone's case.", [agency.status]),
      n("C2", agency.helpTitle, agency.help.source, "reference", "An official page. We don't recommend a particular person or organization.", [agency.help]),
    ],
    uncertainty: "We link to these pages but can't see a case or its status.",
    nextAction: "Check the current status, and keep any letter that gives a reason or a deadline.",
  };
  const list = NO_SENATE.has(offices.state) ? [house, direct] : [house, senate, direct];
  const ids = ["A", "B", "C"] as const;
  return {
    objective,
    intent: "casework",
    topic: "one person's case with a federal agency",
    workspace: input.workspace,
    start: n("start", "The person with the case", place, "found", "Offices help the people they represent, so it's where the person lives that counts, not where your firm is. What you typed stayed in this browser."),
    goal: n("goal", "An office asks the agency", "Status or explanation", "reference", "With a signed privacy release, a congressional office can ask the agency for a status or an explanation. It can't overrule the agency, give legal advice or promise a result."),
    // Routes are re-lettered when a place has no senators.
    routes: list.map((r, i) => ({ ...r, id: ids[i], nodes: r.nodes.map((x, j) => ({ ...x, id: `${ids[i]}${j + 1}` })) as MapRoute["nodes"] })),
    limits: [],
    checkedAt: offices.checkedAt,
  };
}
