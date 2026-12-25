// Which committees cover a topic, by the chambers' own rules: House Rule X,
// clause 1 (119th Congress) and Senate Rule XXV. Fixed list, no model call.
// Names of people are never kept here: they are read from the official
// directories each time (server/services/office-directory.ts).

export const HOUSE_RULES_URL = "https://clerk.house.gov/legislative/house-rules.pdf";
export const SENATE_RULES_URL = "https://www.rules.senate.gov/rules-of-the-senate";

export type HouseCommittee = { code: string; name: string; site: string };
export type SenateCommittee = { code: string; name: string; site: string };

const HOUSE: Record<string, HouseCommittee> = Object.fromEntries(
  (
    [
      ["AG00", "House Committee on Agriculture", "agriculture"],
      ["AP00", "House Committee on Appropriations", "appropriations"],
      ["AS00", "House Committee on Armed Services", "armedservices"],
      ["BA00", "House Committee on Financial Services", "financialservices"],
      ["ED00", "House Committee on Education and Workforce", "edworkforce"],
      ["FA00", "House Committee on Foreign Affairs", "foreignaffairs"],
      ["GO00", "House Committee on Oversight and Government Reform", "oversight"],
      ["HA00", "Committee on House Administration", "cha"],
      ["HM00", "House Committee on Homeland Security", "homeland"],
      ["IF00", "House Committee on Energy and Commerce", "energycommerce"],
      ["II00", "House Committee on Natural Resources", "naturalresources"],
      ["JU00", "House Committee on the Judiciary", "judiciary"],
      ["PW00", "House Committee on Transportation and Infrastructure", "transportation"],
      ["SM00", "House Committee on Small Business", "smallbusiness"],
      ["SY00", "House Committee on Science, Space, and Technology", "science"],
      ["VR00", "House Committee on Veterans' Affairs", "veterans"],
      ["WM00", "House Committee on Ways and Means", "waysandmeans"],
    ] as const
  ).map(([code, name, host]) => [code, { code, name, site: `https://${host}.house.gov/` }]),
);

const SENATE: Record<string, SenateCommittee> = Object.fromEntries(
  (
    [
      ["SLIA", "Senate Committee on Indian Affairs", "indian"],
      ["SSAF", "Senate Committee on Agriculture, Nutrition, and Forestry", "agriculture"],
      ["SSAP", "Senate Committee on Appropriations", "appropriations"],
      ["SSAS", "Senate Committee on Armed Services", "armed-services"],
      ["SSBK", "Senate Committee on Banking, Housing, and Urban Affairs", "banking"],
      ["SSCM", "Senate Committee on Commerce, Science, and Transportation", "commerce"],
      ["SSEG", "Senate Committee on Energy and Natural Resources", "energy"],
      ["SSEV", "Senate Committee on Environment and Public Works", "epw"],
      ["SSFI", "Senate Committee on Finance", "finance"],
      ["SSFR", "Senate Committee on Foreign Relations", "foreign"],
      ["SSGA", "Senate Committee on Homeland Security and Governmental Affairs", "hsgac"],
      ["SSHR", "Senate Committee on Health, Education, Labor, and Pensions", "help"],
      ["SSJU", "Senate Committee on the Judiciary", "judiciary"],
      ["SSRA", "Senate Committee on Rules and Administration", "rules"],
      ["SSSB", "Senate Committee on Small Business and Entrepreneurship", "sbc"],
      ["SSVA", "Senate Committee on Veterans' Affairs", "veterans"],
    ] as const
  ).map(([code, name, host]) => [code, { code, name, site: `https://www.${host}.senate.gov/` }]),
);

type Rule = { label: string; test: RegExp; house: string; senate: string };

// First match wins, so a narrower subject sits above a wider one: "veterans'
// housing" is a veterans question, and "Medicare" goes to the tax committees.
const RULES: Rule[] = [
  { label: "veterans' affairs", test: /\bveterans?\b|\bVA\b|\bG\.?I\.? Bill\b/i, house: "VR00", senate: "SSVA" },
  { label: "Native American affairs", test: /\btrib(?:al|es?)\b|\bnative american|\bindian (?:affairs|country|health|education|gaming)\b|\balaska native/i, house: "II00", senate: "SLIA" },
  { label: "defense and the armed forces", test: /\bmilitary\b|\bdefen[sc]e\b|\barmed (?:forces|services)\b|\bservice ?members?\b|\bNDAA\b|\bpentagon\b|\bnavy\b|\barmy\b|\bair force\b|\bmarine corps\b|\bnational guard\b|\b(?:on-?)?base housing\b|\bbarracks\b/i, house: "AS00", senate: "SSAS" },
  { label: "small business", test: /\bsmall business(?:es)?\b|\bSBA\b|\bentrepreneur/i, house: "SM00", senate: "SSSB" },
  { label: "immigration", test: /\bimmigra|\bvisas?\b|\basylum\b|\brefugees?\b|\bDACA\b/i, house: "JU00", senate: "SSJU" },
  { label: "Medicare, Social Security, taxes and trade", test: /\bmedicare\b|\bsocial security\b|\btax(?:es|ation|payers?)?\b|\btariffs?\b|\btrade (?:agreements?|deals?|policy)\b|\bcustoms\b|\bIRS\b/i, house: "WM00", senate: "SSFI" },
  { label: "farming, food and nutrition", test: /\bfarm(?:s|ers?|ing)?\b|\bagricultur|\bcrops?\b|\bSNAP\b|\bfood stamps?\b|\bnutrition\b|\brural development\b|\blivestock\b/i, house: "AG00", senate: "SSAF" },
  { label: "the civil service and Postal Service", test: /\bpostal\b|\bUSPS\b|\bcivil service\b|\bfederal (?:employees?|workers?|workforce)\b|\bcensus\b/i, house: "GO00", senate: "SSGA" },
  { label: "education and labor", test: /\beducation\b|\bschools?\b|\bstudents?\b|\bcolleges?\b|\bteachers?\b|\bworkforce\b|\blabor\b|\bworkers?\b|\bwages?\b|\bapprentice/i, house: "ED00", senate: "SSHR" },
  { label: "public health", test: /\bhealth(?:care)?\b|\bhospitals?\b|\bdrugs?\b|\bopioids?\b|\bmedic(?:al|ines?)\b|\bvaccin|\bFDA\b|\bNIH\b|\bCDC\b/i, house: "IF00", senate: "SSHR" },
  { label: "banking, housing and finance", test: /\bbank(?:s|ing)?\b|\bhousing\b|\bmortgages?\b|\bhomeless|\bsecurities\b|\bcredit unions?\b|\bcrypto|\bstablecoins?\b/i, house: "BA00", senate: "SSBK" },
  { label: "homeland security", test: /\bhomeland\b|\bborder\b|\bcyber ?-?security\b|\bTSA\b|\bcritical infrastructure\b/i, house: "HM00", senate: "SSGA" },
  { label: "disasters and emergencies", test: /\bFEMA\b|\bdisasters?\b|\bemergency management\b|\bhurricanes?\b/i, house: "PW00", senate: "SSGA" },
  { label: "communications and consumer protection", test: /\bbroadband\b|\btelecom|\bspectrum\b|\bconsumer (?:protection|privacy)\b|\bdata privacy\b|\binternet\b|\bFCC\b/i, house: "IF00", senate: "SSCM" },
  { label: "science and technology", test: /\bartificial intelligence\b|\bAI\b|\bspace (?:exploration|policy|programs?|launch)\b|\bcommercial space\b|\bNASA\b|\bscien(?:ce|tific)\b|\btechnology\b|\bquantum\b/i, house: "SY00", senate: "SSCM" },
  { label: "aviation and rail", test: /\baviation\b|\bairports?\b|\bairlines?\b|\bFAA\b|\brail(?:roads?|ways?)?\b/i, house: "PW00", senate: "SSCM" },
  { label: "highways and water infrastructure", test: /\bhighways?\b|\broads?\b|\bbridges?\b|\btransportation\b|\btransit\b|\binfrastructure\b|\bclean water\b|\bwastewater\b/i, house: "PW00", senate: "SSEV" },
  { label: "public lands and natural resources", test: /\bpublic lands?\b|\bnational parks?\b|\bmining\b|\bminerals?\b|\bforests?\b/i, house: "II00", senate: "SSEG" },
  { label: "federal permitting", test: /\bpermitting\b|\bNEPA\b/i, house: "II00", senate: "SSEV" },
  { label: "energy", test: /\benergy\b|\belectric(?:ity)?\b|\bnuclear\b|\boil\b|\bnatural gas\b|\bsolar\b|\bpower grid\b/i, house: "IF00", senate: "SSEG" },
  { label: "the environment", test: /\benvironment|\bEPA\b|\bclean air\b|\bpollution\b|\bPFAS\b/i, house: "IF00", senate: "SSEV" },
  { label: "foreign affairs", test: /\bforeign (?:affairs|aid|policy|assistance|relations)\b|\bdiploma(?:cy|tic)\b|\bsanctions?\b|\bembass(?:y|ies)\b|\btreat(?:y|ies)\b/i, house: "FA00", senate: "SSFR" },
  { label: "elections", test: /\belections?\b|\bvoting\b|\bvoters?\b|\bcampaign finance\b/i, house: "HA00", senate: "SSRA" },
  { label: "the courts, crime and patents", test: /\bcourts?\b|\bjudicia|\bjudges?\b|\bcrim(?:e|es|inal)\b|\bprisons?\b|\bpatents?\b|\bcopyrights?\b|\bantitrust\b/i, house: "JU00", senate: "SSJU" },
  { label: "federal spending", test: /\bappropriations?\b|\bearmarks?\b|\bcommunity project funding\b/i, house: "AP00", senate: "SSAP" },
];

export type TopicCommittees = { label: string; house: HouseCommittee; senate: SenateCommittee };

/** The one committee in each chamber that covers this subject, or null when we can't tell. */
export function committeesFor(subject: string): TopicCommittees | null {
  const text = subject.replace(/[\u2018\u2019]/g, "'");
  const hit = RULES.find((r) => r.test.test(text));
  return hit ? { label: hit.label, house: HOUSE[hit.house], senate: SENATE[hit.senate] } : null;
}

export const ALL_COMMITTEES = { house: Object.values(HOUSE), senate: Object.values(SENATE) };
