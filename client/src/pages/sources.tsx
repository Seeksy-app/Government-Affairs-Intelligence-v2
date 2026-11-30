import { useState, type ComponentType } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Building2,
  CloudSun,
  Database,
  ExternalLink,
  FileText,
  Landmark,
  Mail,
  Newspaper,
  Quote,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { Icon3D, type Icon3DName } from "@/components/icon-3d";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Sources (Nov 2026 redesign). Client-facing inventory of what powers the
// platform. Keep it accurate: firms read this page during security and
// procurement review. Live on/off comes from GET /api/integrations/status
// (booleans only, never key names); everything else describes how the app
// works today. What each service *sees* about a firm lives on Security.

type Icon = ComponentType<{ className?: string }>;
type Category = "government" | "data" | "research" | "media" | "workspace";
type Status = {
  congress: boolean;
  legiscan: boolean;
  legistorm: boolean;
  weather: "accuweather" | "nws";
  research: boolean;
  writing: boolean;
  email: boolean;
  miro: boolean;
  // Per-service flags (older servers may not send these).
  anthropic?: boolean;
  parallel?: boolean;
  perplexity?: boolean;
  firecrawl?: boolean;
  peopleData?: boolean;
};
// How a source's state is decided: a live check, a fixed state, or a link we
// point to but don't pull from.
type Live = keyof Omit<Status, "weather"> | "saved" | "always" | "reference";

interface Source {
  name: string;
  category: Category;
  icon: Icon;
  description: string;
  usedIn: string[];
  url?: string;
  live: Live;
  note?: string;
  /** Show only when the weather source matches. */
  weather?: Status["weather"];
}

const SOURCES: Source[] = [
  // Government
  {
    name: "Congress.gov",
    category: "government",
    icon: Landmark,
    description: "The official record of federal bills, sponsors, actions, members and committees, with Congressional Research Service summaries.",
    usedIn: ["Bills", "Should I be worried?", "Members"],
    url: "https://www.congress.gov",
    live: "congress",
  },
  {
    name: "LegiScan",
    category: "government",
    icon: Landmark,
    description: "Bill status and actions for all 50 state legislatures, checked for changes every six hours.",
    usedIn: ["State bills", "Bill alerts"],
    url: "https://legiscan.com",
    live: "legiscan",
    note: "Licensed under CC BY 4.0 and credited wherever it appears.",
  },
  {
    name: "Federal agency press releases",
    category: "government",
    icon: Building2,
    description: "Newsroom feeds from federal departments and agencies, collected through the day and ranked for your firm.",
    usedIn: ["Press", "Morning brief", "Should I be worried?"],
    live: "always",
  },
  {
    name: "Federal Register",
    category: "government",
    icon: FileText,
    description: "The daily journal of the U.S. government: rules, proposed rules and public notices.",
    usedIn: ["News", "Should I be worried?"],
    url: "https://www.federalregister.gov",
    live: "always",
  },
  {
    name: "National Weather Service",
    category: "government",
    icon: CloudSun,
    description: "Severe weather alerts for every state, plus the forecast for the Capitol that sits above Weather watch.",
    usedIn: ["Weather watch"],
    url: "https://www.weather.gov",
    live: "always",
  },
  {
    name: "National Hurricane Center",
    category: "government",
    icon: CloudSun,
    description: "Active tropical storms and hurricanes, with official advisories.",
    usedIn: ["Weather watch"],
    url: "https://www.nhc.noaa.gov",
    live: "always",
  },
  {
    name: "FEMA disaster declarations",
    category: "government",
    icon: Building2,
    description: "Major disaster, emergency and fire declarations from OpenFEMA, the first step toward federal aid and supplemental funding.",
    usedIn: ["Weather watch"],
    url: "https://www.fema.gov/about/openfema/data-sets",
    live: "always",
  },
  {
    name: "OPM operating status",
    category: "government",
    icon: Building2,
    description: "Whether federal offices in the Washington, D.C. area are open, delayed or closed.",
    usedIn: ["Weather watch"],
    url: "https://www.opm.gov/policy-data-oversight/snow-dismissal-procedures/current-status/",
    live: "always",
  },
  {
    name: "House staff directory",
    category: "government",
    icon: Users,
    description: "The official House of Representatives directory of offices and positions.",
    usedIn: ["Staff Directory"],
    url: "https://directory.house.gov",
    live: "always",
  },
  {
    name: "GPO govinfo",
    category: "government",
    icon: FileText,
    description: "The Government Publishing Office's official bill texts. We search it so you can find a bill by name or topic, not just its number.",
    usedIn: ["Bills", "Bill Influence"],
    url: "https://www.govinfo.gov",
    live: "congress",
  },
  // Directories & markets
  {
    name: "LegiStorm",
    category: "data",
    icon: Users,
    description: "The congressional staff directory: about 16,700 current staffers with titles, offices, email addresses and past positions.",
    usedIn: ["Staff Directory", "Research assistant", "Path Finder"],
    url: "https://www.legistorm.com",
    live: "saved",
    note: "We're working from our saved copy, last refreshed March 24, 2026. New hires and departures since then may be missing.",
  },
  {
    name: "People Data Labs",
    category: "data",
    icon: Users,
    description: "Career history, education and organizations when you look up a contact.",
    usedIn: ["Contacts"],
    url: "https://www.peopledatalabs.com",
    live: "peopleData",
  },
  {
    name: "Kalshi",
    category: "data",
    icon: BarChart3,
    description: "Regulated prediction-market odds on elections and policy outcomes, refreshed every few minutes.",
    usedIn: ["Markets", "Today"],
    url: "https://kalshi.com",
    live: "always",
  },
  {
    name: "Polymarket",
    category: "data",
    icon: BarChart3,
    description: "A second view of market odds on the same questions, switchable on the Markets page.",
    usedIn: ["Markets"],
    url: "https://polymarket.com",
    live: "always",
  },
  {
    name: "AccuWeather",
    category: "data",
    icon: CloudSun,
    description: "The five-day forecast for Washington, D.C., in place of the National Weather Service forecast.",
    usedIn: ["Weather watch"],
    url: "https://www.accuweather.com",
    live: "always",
    weather: "accuweather",
    note: "Credited with a link wherever its forecast appears.",
  },
  // Research & writing
  {
    name: "Anthropic Claude",
    category: "research",
    icon: Sparkles,
    description: "Writes answers, briefs and topic cards, ranks the morning brief, and runs the Research assistant. Every claim in an answer cites a source you can open.",
    usedIn: ["Should I be worried?", "Morning brief", "Cards", "Research assistant"],
    url: "https://www.anthropic.com",
    live: "anthropic",
  },
  {
    name: "Parallel",
    category: "research",
    icon: Search,
    description: "Finds and reads current reporting and official pages behind each answer, and runs Dig deeper.",
    usedIn: ["Should I be worried?", "Dig deeper", "Organization profiles"],
    url: "https://parallel.ai",
    live: "parallel",
  },
  {
    name: "Perplexity",
    category: "research",
    icon: Search,
    description: "Web research for staffer backgrounds, research projects and Path Finder strategy notes.",
    usedIn: ["Research", "Path Finder"],
    url: "https://www.perplexity.ai",
    live: "perplexity",
  },
  {
    name: "Firecrawl",
    category: "research",
    icon: FileText,
    description: "Reads agency newsrooms that block automated readers, and web pages you add to research projects.",
    usedIn: ["Press", "Research"],
    url: "https://www.firecrawl.dev",
    live: "firecrawl",
  },
  // Hearings & media
  {
    name: "Hearing transcripts",
    category: "media",
    icon: Radio,
    description: "Transcripts taken from published hearing and floor video, so you can search what was said.",
    usedIn: ["Hearings", "Research"],
    live: "always",
  },
  {
    name: "C-SPAN Video Library",
    category: "media",
    icon: Radio,
    description: "The archive of congressional proceedings and hearings.",
    usedIn: ["Reference"],
    url: "https://www.c-span.org/video/",
    live: "reference",
  },
  {
    name: "Senate video and audio",
    category: "media",
    icon: Radio,
    description: "Official Senate committee hearing recordings and floor proceedings.",
    usedIn: ["Reference"],
    url: "https://www.senate.gov/committees/video-audio.htm",
    live: "reference",
  },
  {
    name: "House Office of the Clerk",
    category: "media",
    icon: Radio,
    description: "Official House hearing video and floor proceedings.",
    usedIn: ["Reference"],
    url: "https://clerk.house.gov",
    live: "reference",
  },
  // Your workspace
  {
    name: "Policy news",
    category: "workspace",
    icon: Newspaper,
    description: "Stories from national and trade outlets such as Politico, The Hill and Roll Call, plus think tanks and agencies, scored for your clients.",
    usedIn: ["News", "Morning brief"],
    live: "always",
  },
  {
    name: "Contacts and clients",
    category: "workspace",
    icon: Database,
    description: "Your firm's contacts, lists, clients and notes. Private to your firm.",
    usedIn: ["People"],
    live: "always",
  },
  {
    name: "Research projects",
    category: "workspace",
    icon: Database,
    description: "Documents, links and briefs you organize by project. Private to your firm.",
    usedIn: ["Research"],
    live: "always",
  },
  {
    name: "Resend",
    category: "workspace",
    icon: Mail,
    description: "Sends invites, password resets, bill alerts and card replies.",
    usedIn: ["Email"],
    url: "https://resend.com",
    live: "email",
  },
  {
    name: "Miro",
    category: "workspace",
    icon: Database,
    description: "Builds a board when you export a contact to Miro.",
    usedIn: ["Contacts"],
    url: "https://miro.com",
    live: "miro",
  },
];

const CATEGORIES: { id: Category; label: string; description: string; icon: Icon3DName }[] = [
  { id: "government", label: "Government", description: "Official federal and state legislative, agency and emergency sources.", icon: "bills" },
  { id: "data", label: "Directories & markets", description: "Licensed directories and market data.", icon: "people" },
  { id: "research", label: "Research & writing", description: "Services that find, read and write, always with citations.", icon: "research" },
  { id: "media", label: "Hearings & media", description: "Hearing and floor video, audio and transcripts.", icon: "hearings" },
  { id: "workspace", label: "News & your workspace", description: "Outlets we follow, and what your team creates (private to your firm).", icon: "grid" },
];

const PRINCIPLES: { icon: Icon; title: string; body: string }[] = [
  {
    icon: Landmark,
    title: "Official first",
    body: "Bills, actions and agency news come straight from Congress.gov, state legislatures and agency newsrooms, not from summaries of them.",
  },
  {
    icon: Quote,
    title: "Every claim cited",
    body: "Answers and cards link each statement to the source behind it, so you can check it before a client sees it.",
  },
  {
    icon: ShieldCheck,
    title: "Your work stays yours",
    body: "Public sources only get general lookups like a bill number. What each service sees about your firm is on the Security page.",
  },
];

type View = "all" | Category;

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

type State = { label: string; tone: "on" | "saved" | "off" | "reference" | "unknown" };

function stateFor(s: Source, status: Status | undefined, failed: boolean): State | null {
  if (s.live === "reference") return { label: "Reference link", tone: "reference" };
  if (s.live === "saved") return { label: "Saved copy", tone: "saved" };
  if (s.live === "always") return { label: "In use", tone: "on" };
  if (failed) return { label: "Status unavailable", tone: "unknown" };
  if (!status) return null; // still checking
  const on = status[s.live];
  if (on === undefined) return { label: "In use", tone: "on" };
  return on ? { label: "Connected", tone: "on" } : { label: "Not connected", tone: "off" };
}

const STATE_CLASS: Record<State["tone"], string> = {
  on: "bg-primary/10 text-primary",
  saved: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  off: "bg-muted text-muted-foreground",
  reference: "border text-muted-foreground",
  unknown: "border border-dashed text-muted-foreground",
};

const DOT_CLASS: Record<State["tone"], string> = {
  on: "bg-primary",
  saved: "bg-amber-500",
  off: "bg-muted-foreground/50",
  reference: "hidden",
  unknown: "hidden",
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export default function SourcesPage() {
  const [view, setView] = useState<View>("all");
  const statusQuery = useQuery<Status>({ queryKey: ["/api/integrations/status"], retry: 1 });
  const status = statusQuery.data;
  const failed = statusQuery.isError;

  // AccuWeather only appears when it's the forecast in use.
  const sources = SOURCES.filter((s) => !s.weather || (status && status.weather === s.weather));
  const inUse = sources.filter((s) => s.live !== "reference");
  const official = inUse.filter((s) => s.category === "government").length;
  const states = sources.map((s) => stateFor(s, status, failed));
  const offCount = states.filter((st) => st?.tone === "off").length;

  const stats = ([
    { label: `${inUse.length} sources in use`, tone: "primary" },
    { label: `${official} official government` },
    status ? (offCount ? { label: `${offCount} not connected` } : { label: "All connected" }) : null,
  ] as (HeaderStat | null)[]).filter((x): x is HeaderStat => x !== null);

  const visible = view === "all" ? CATEGORIES : CATEGORIES.filter((c) => c.id === view);

  return (
    <PageShell>
      <PageHeader
        variant="band"
        icon="grid"
        eyebrow="Account"
        title={<span data-testid="text-sources-title">Sources</span>}
        description="Where every bill, answer, alert and directory entry comes from, and what's connected right now."
        stats={stats}
      >
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1">
            <TabsTrigger value="all" className={BAND_TAB} data-testid="tab-sources-all">
              All
            </TabsTrigger>
            {CATEGORIES.map((c) => (
              <TabsTrigger key={c.id} value={c.id} className={BAND_TAB} data-testid={`tab-sources-${c.id}`}>
                {c.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </PageHeader>

      {view === "all" && (
        <div className="mb-8 grid gap-3 md:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <p.icon className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold leading-tight">
                  <BadgeCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                  {p.title}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{p.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {failed && (
        <p className="mb-6 rounded-xl border border-dashed p-4 text-sm text-muted-foreground" data-testid="status-error">
          We couldn't check which services are connected just now, so those show as "Status unavailable". Everything
          else on this page is current. Reload to try again.
        </p>
      )}

      <div className="space-y-10">
        {visible.map((c) => {
          const list = sources.filter((s) => s.category === c.id);
          if (list.length === 0) return null;
          return (
            <section key={c.id} data-testid={`sources-${c.id}`}>
              <div className="mb-3 flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border bg-card shadow-sm">
                  <Icon3D name={c.icon} className="h-9 w-9" />
                </span>
                <SectionHeader title={c.label} count={list.length} description={c.description} className="mb-0 flex-1" />
              </div>
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {list.map((s) => (
                  <SourceCard key={s.name} source={s} state={stateFor(s, status, failed)} />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <Link
        href="/security"
        className="group mt-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md sm:p-5"
        data-testid="link-security"
      >
        <span className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheck className="h-[18px] w-[18px]" />
          </span>
          <span>
            <span className="block font-semibold">What does each service see about your firm?</span>
            <span className="block text-sm text-muted-foreground">
              The Security page lists every service that handles your firm's information, and exactly what it gets.
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
          Open Security
          <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </Link>
    </PageShell>
  );
}

function SourceCard({ source: s, state }: { source: Source; state: State | null }) {
  return (
    <div className="flex flex-col rounded-xl border bg-card p-4 shadow-sm sm:p-5" data-testid={`source-${slug(s.name)}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <s.icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="font-semibold leading-tight">{s.name}</p>
            {state ? (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${STATE_CLASS[state.tone]}`}
                data-testid={`state-${slug(s.name)}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[state.tone]}`} aria-hidden />
                {state.label}
              </span>
            ) : (
              <Skeleton className="h-5 w-20 rounded-full" />
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
          {s.note && <p className="mt-2 text-xs text-muted-foreground">{s.note}</p>}
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
        <div className="flex flex-wrap gap-1.5">
          {s.usedIn.map((u) => (
            <span key={u} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground/70">
              {u}
            </span>
          ))}
        </div>
        {s.url && (
          <a
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            aria-label={`Visit ${s.name} (opens in a new tab)`}
            data-testid={`link-${slug(s.name)}`}
          >
            Visit
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}
