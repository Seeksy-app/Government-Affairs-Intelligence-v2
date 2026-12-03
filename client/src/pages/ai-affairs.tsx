import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, Info, Loader2, Newspaper, Search, X } from "lucide-react";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UsMap, stepFill, useStateNames, MAP_EMPTY_FILL, BLUE_STEPS } from "@/components/us-map";
import { MemberPhoto } from "@/lib/member-photos";
import { apiRequest } from "@/lib/queryClient";
import { friendlyError } from "@/lib/api-errors";
import { cn } from "@/lib/utils";

// ─── Types (server/services/ai-affairs.ts) ───────────────────────────────────

type Stage = "introduced" | "advancing" | "passed" | "enacted" | "stalled";

interface BillRow {
  id: number;
  jurisdiction: string;
  label: string;
  title: string;
  stage: Stage;
  stageLabel: string;
  lastAction: string | null;
  lastActionDate: string | null;
  url: string | null;
  congressUrl: string | null;
  sponsor: string | null;
  cosponsors: number;
}
interface Overview {
  notReady?: boolean;
  ready: boolean;
  lastUpdated: string | null;
  federal: Record<Stage, number> & { total: number };
  states: Record<string, { total: number; enacted: number; passed: number; advancing: number }>;
  stateTotals: { bills: number; enacted: number; statesWithLaws: number; statesWithBills: number };
  recent: BillRow[];
  attribution: string;
}
interface Member {
  bioguideId: string;
  name: string;
  party: string;
  state: string;
  chamber: string;
  district: number | null;
  imageUrl: string | null;
  score: number;
  band: string;
  sponsored: number;
  cosponsored: number;
  movedOrLaw: number;
}
interface NewsItem {
  title: string;
  link: string;
  source: string | null;
  date: string | null;
  snippet: string | null;
}

type Tab = "overview" | "bills" | "members";

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

const STAGE_ORDER: Stage[] = ["introduced", "advancing", "passed", "enacted", "stalled"];
const FEDERAL_STAGE_LABEL: Record<Stage, string> = {
  introduced: "Introduced",
  advancing: "Moving (committee or one chamber)",
  passed: "Passed Congress",
  enacted: "Law",
  stalled: "Stalled or vetoed",
};
const STAGE_CHIP: Record<Stage, string> = {
  introduced: "bg-muted text-muted-foreground",
  advancing: "bg-primary/10 text-primary",
  passed: "bg-[#078ACB]/20 text-[#06689A] dark:text-[#6CC3EE]",
  enacted: "bg-[#14253D] text-white dark:bg-white dark:text-[#14253D]",
  stalled: "bg-muted text-muted-foreground line-through decoration-1",
};

function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

function readParams() {
  const p = new URLSearchParams(window.location.search);
  const t = p.get("tab") as Tab | null;
  return { tab: t && ["overview", "bills", "members"].includes(t) ? t : "overview", state: p.get("state")?.toUpperCase() ?? null };
}

export default function AiAffairsPage() {
  const init = readParams();
  const [tab, setTab] = useState<Tab>(init.tab as Tab);
  const [billScope, setBillScope] = useState<string>(init.state ?? "all");

  useEffect(() => {
    const p = new URLSearchParams();
    if (tab !== "overview") p.set("tab", tab);
    if (tab === "bills" && billScope !== "all") p.set("state", billScope);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }, [tab, billScope]);

  const { data: overview, isLoading } = useQuery<Overview>({ queryKey: ["/api/ai-affairs/overview"], staleTime: 10 * 60 * 1000 });

  const stats: HeaderStat[] | undefined =
    overview?.ready
      ? [
          { label: `${plural(overview.federal.total, "AI bill")} in Congress`, tone: "primary" },
          { label: `${plural(overview.stateTotals.bills, "state AI bill")} in ${overview.stateTotals.statesWithBills} states` },
          { label: `${plural(overview.stateTotals.statesWithLaws, "state")} with new AI laws` },
        ]
      : undefined;

  const openState = (code: string) => {
    setBillScope(code);
    setTab("bills");
  };

  return (
    <PageShell>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <PageHeader
          variant="band"
          icon="ai"
          eyebrow="Legislation"
          title="AI Affairs"
          description="Where artificial intelligence legislation stands in Congress and every state, and which members of Congress are engaged on it."
          stats={stats}
        >
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1" aria-label="AI Affairs views">
            <TabsTrigger value="overview" className={BAND_TAB} data-testid="tab-ai-overview">Where things stand</TabsTrigger>
            <TabsTrigger value="bills" className={BAND_TAB} data-testid="tab-ai-bills">Bills</TabsTrigger>
            <TabsTrigger value="members" className={BAND_TAB} data-testid="tab-ai-members">Members of Congress</TabsTrigger>
          </TabsList>
        </PageHeader>
      </Tabs>

      {isLoading ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Skeleton className="h-[420px] w-full" />
          <Skeleton className="h-[420px] w-full" />
        </div>
      ) : !overview || overview.notReady || !overview.ready ? (
        <NotReady setup={!!overview?.notReady} />
      ) : tab === "overview" ? (
        <OverviewTab data={overview} onState={openState} onBills={() => setTab("bills")} />
      ) : tab === "bills" ? (
        <BillsTab scope={billScope} setScope={setBillScope} states={overview.states} attribution={overview.attribution} />
      ) : (
        <MembersTab />
      )}

      {overview?.ready && (
        <p className="mt-6 text-xs text-muted-foreground">
          {overview.attribution} Federal sponsors and status from Congress.gov.
          {overview.lastUpdated && ` Updated ${new Date(overview.lastUpdated).toLocaleDateString(undefined, { month: "short", day: "numeric" })}; refreshed weekly.`}
        </p>
      )}
    </PageShell>
  );
}

function NotReady({ setup }: { setup: boolean }) {
  return (
    <div className="rounded-lg border border-dashed bg-card p-8 text-center shadow-sm">
      <p className="text-lg font-semibold">{setup ? "AI Affairs is almost ready" : "Gathering AI bills"}</p>
      <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
        {setup
          ? "Its database table hasn't been created yet. Once it is, the first search of Congress and all 50 legislatures runs within a few minutes."
          : "The first search of Congress and all 50 state legislatures is running. Bills and member scores appear here within a few minutes."}
      </p>
    </div>
  );
}

// ─── Where things stand ──────────────────────────────────────────────────────

function OverviewTab({ data, onState, onBills }: { data: Overview; onState: (code: string) => void; onBills: () => void }) {
  const names = useStateNames();
  const max = Math.max(0, ...Object.values(data.states).map((s) => s.total));
  const ringed = useMemo(() => new Set(Object.entries(data.states).filter(([, s]) => s.enacted > 0).map(([c]) => c)), [data.states]);
  const leaders = Object.entries(data.states)
    .sort(([, a], [, b]) => b.enacted - a.enacted || b.passed - a.passed || b.total - a.total)
    .slice(0, 8);
  const fedMax = Math.max(1, ...STAGE_ORDER.map((s) => data.federal[s]));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-6">
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <SectionHeader
            title="Congress"
            count={data.federal.total}
            description="AI bills and resolutions in the current Congress, by how far they've gone."
            actions={<Button variant="outline" size="sm" onClick={onBills}>See the bills</Button>}
          />
          <div className="space-y-2.5">
            {STAGE_ORDER.map((s) => (
              <div key={s} className="grid grid-cols-[180px_minmax(0,1fr)_48px] items-center gap-3 text-sm">
                <span className="text-muted-foreground">{FEDERAL_STAGE_LABEL[s]}</span>
                <span className="h-3 overflow-hidden rounded-sm bg-muted">
                  <span
                    className={cn("block h-full rounded-sm", s === "enacted" ? "bg-[#14253D] dark:bg-white" : s === "stalled" ? "bg-muted-foreground/40" : "bg-[#078ACB]")}
                    style={{ width: `${(data.federal[s] / fedMax) * 100}%`, opacity: s === "introduced" ? 0.45 : 1 }}
                  />
                </span>
                <span className="text-right font-semibold tabular-nums">{data.federal[s].toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <SectionHeader
            title="The states"
            count={data.stateTotals.bills}
            description="AI bills in each legislature's current session. Ringed states have passed at least one into law. Click a state for its bills."
          />
          <UsMap
            fillFor={(c) => stepFill(data.states[c]?.total ?? 0, max)}
            selected={null}
            onPick={onState}
            ringed={ringed}
            badgeFor={(c) => data.states[c]?.total ?? 0}
            describe={(c) => {
              const s = data.states[c];
              if (!s) return "No AI bills this session";
              return [plural(s.total, "AI bill"), s.enacted && `${s.enacted} law${s.enacted === 1 ? "" : "s"}`, s.passed && `${s.passed} passed`].filter(Boolean).join(" · ");
            }}
          />
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm ring-1 ring-border" style={{ background: MAP_EMPTY_FILL }} />None
            </span>
            <span className="flex items-center gap-1.5">
              Fewer
              <span className="flex overflow-hidden rounded-sm ring-1 ring-border">
                {BLUE_STEPS.map((c) => <span key={c} className="h-3 w-6" style={{ background: c }} />)}
              </span>
              More (up to {max})
            </span>
            <span className="flex items-center gap-1.5">
              <svg width="22" height="12" aria-hidden><rect x="1" y="1" width="20" height="10" rx="2" fill="none" stroke="#078ACB" strokeWidth="2.5" /></svg>
              Has a new AI law
            </span>
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-6">
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <SectionHeader title="States furthest along" description="Ranked by new laws, then bills passed, then bills filed." />
          <ol className="divide-y">
            {leaders.map(([code, s], i) => (
              <li key={code}>
                <button type="button" onClick={() => onState(code)} className="flex w-full items-center gap-3 py-2 text-left hover:text-primary">
                  <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{names[code] ?? code}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[s.enacted && `${s.enacted} law${s.enacted === 1 ? "" : "s"}`, s.passed && `${s.passed} passed`, plural(s.total, "bill")].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <SectionHeader title="Latest movement" description="The most recent action on AI bills that have gone past introduction." />
          <ul className="space-y-3">
            {data.recent.map((b) => <BillItem key={b.id} b={b} compact />)}
          </ul>
        </div>
      </div>
    </div>
  );
}

function BillItem({ b, compact = false }: { b: BillRow; compact?: boolean }) {
  const href = b.congressUrl ?? b.url ?? undefined;
  return (
    <li className={cn(!compact && "rounded-md border bg-card p-3 shadow-sm")}>
      <div className="flex flex-wrap items-center gap-2">
        <a href={href} target="_blank" rel="noreferrer" className="text-sm font-semibold hover:underline">{b.label}</a>
        <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold", STAGE_CHIP[b.stage])}>{b.stageLabel}</span>
        {b.lastActionDate && <span className="ml-auto text-xs tabular-nums text-muted-foreground">{b.lastActionDate}</span>}
      </div>
      <p className={cn("mt-1 text-sm text-foreground/85", compact ? "line-clamp-2" : "line-clamp-3")}>{b.title}</p>
      {!compact && (b.sponsor || b.cosponsors > 0) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {b.sponsor && `Sponsor: ${b.sponsor}`}
          {b.cosponsors > 0 && `${b.sponsor ? " · " : ""}${plural(b.cosponsors, "co-sponsor")}`}
        </p>
      )}
      {b.lastAction && <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{b.lastAction}</p>}
    </li>
  );
}

// ─── Bills ───────────────────────────────────────────────────────────────────

function BillsTab({
  scope,
  setScope,
  states,
  attribution,
}: {
  scope: string;
  setScope: (s: string) => void;
  states: Overview["states"];
  attribution: string;
}) {
  const names = useStateNames();
  const [stage, setStage] = useState<string>("all");
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim()), 300);
    return () => clearTimeout(t);
  }, [qInput]);

  const params = new URLSearchParams();
  if (scope !== "all") params.set("jurisdiction", scope);
  if (stage !== "all") params.set("stage", stage);
  if (q) params.set("q", q);
  const { data, isFetching } = useQuery<{ total: number; rows: BillRow[] }>({
    queryKey: [`/api/ai-affairs/bills?${params.toString()}`],
    staleTime: 5 * 60 * 1000,
  });

  const stateCodes = Object.keys(states).sort((a, b) => (names[a] ?? a).localeCompare(names[b] ?? b));

  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger className="w-[200px]" data-testid="select-ai-scope"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Congress and states</SelectItem>
            <SelectItem value="US">Congress only</SelectItem>
            <SelectItem value="STATES">All states</SelectItem>
            {stateCodes.map((c) => (
              <SelectItem key={c} value={c}>{names[c] ?? c} ({states[c].total})</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={stage} onValueChange={setStage}>
          <SelectTrigger className="w-[180px]" data-testid="select-ai-stage"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any stage</SelectItem>
            <SelectItem value="enacted">Law</SelectItem>
            <SelectItem value="passed">Passed legislature</SelectItem>
            <SelectItem value="advancing">Moving</SelectItem>
            <SelectItem value="introduced">Introduced</SelectItem>
            <SelectItem value="stalled">Stalled or vetoed</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Search titles, bill numbers, sponsors" className="pl-9" data-testid="input-ai-search" />
        </div>
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {data && plural(data.total, "bill")}
        </span>
      </div>
      {!data ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : data.rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No AI bills match.</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">{data.rows.map((b) => <BillItem key={b.id} b={b} />)}</ul>
      )}
      {data && data.total > data.rows.length && (
        <p className="mt-3 text-xs text-muted-foreground">Showing the first {data.rows.length}. Narrow by state or stage to see the rest.</p>
      )}
      <p className="mt-4 text-[11px] text-muted-foreground">{attribution}</p>
    </div>
  );
}

// ─── Members ─────────────────────────────────────────────────────────────────

function scoreTone(score: number) {
  if (score >= 75) return "bg-[#14253D] dark:bg-white";
  if (score >= 45) return "bg-[#078ACB]";
  if (score >= 20) return "bg-[#078ACB]/60";
  return "bg-muted-foreground/40";
}

function partyChip(p: string) {
  const cls =
    p === "D" ? "bg-[#3B6FB6]/12 text-[#2F5E9E] dark:text-[#8FB4E8]" :
    p === "R" ? "bg-[#B4524A]/12 text-[#9A443D] dark:text-[#E29A93]" :
    "bg-muted text-muted-foreground";
  return <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-bold", cls)}>{p}</span>;
}

function MembersTab() {
  const names = useStateNames();
  const { data } = useQuery<{ members: Member[]; method: string }>({ queryKey: ["/api/ai-affairs/members"], staleTime: 10 * 60 * 1000 });
  const [sort, setSort] = useState<"least" | "most">("least");
  const [chamber, setChamber] = useState("all");
  const [party, setParty] = useState("all");
  const [state, setState] = useState("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Member | null>(null);

  const rows = useMemo(() => {
    let list = data?.members ?? [];
    if (chamber !== "all") list = list.filter((m) => m.chamber === chamber);
    if (party !== "all") list = list.filter((m) => (party === "I" ? m.party !== "D" && m.party !== "R" : m.party === party));
    if (state !== "all") list = list.filter((m) => m.state === state);
    const needle = q.trim().toLowerCase();
    if (needle) list = list.filter((m) => m.name.toLowerCase().includes(needle));
    return [...list].sort((a, b) => (sort === "least" ? a.score - b.score : b.score - a.score) || a.name.localeCompare(b.name));
  }, [data, chamber, party, state, q, sort]);

  const bands = useMemo(() => {
    const out: Record<string, number> = {};
    for (const m of data?.members ?? []) out[m.band] = (out[m.band] ?? 0) + 1;
    return out;
  }, [data]);

  const stateCodes = Array.from(new Set((data?.members ?? []).map((m) => m.state))).sort((a, b) => (names[a] ?? a).localeCompare(names[b] ?? b));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="min-w-0 rounded-lg border bg-card p-5 shadow-sm">
        <SectionHeader
          title="AI engagement score"
          count={data?.members.length ?? null}
          description="1–100, from each member's AI bills in this Congress. Low means they haven't engaged on AI on the record yet."
        />
        {data && (
          <div className="mb-4 flex flex-wrap gap-2 text-xs">
            {["Not yet engaged", "Getting involved", "Engaged", "Leading"].map((b) => (
              <span key={b} className="rounded-full bg-muted px-2.5 py-1 font-semibold text-muted-foreground">
                {b}: <span className="tabular-nums text-foreground">{bands[b] ?? 0}</span>
              </span>
            ))}
          </div>
        )}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Select value={sort} onValueChange={(v) => setSort(v as "least" | "most")}>
            <SelectTrigger className="w-[170px]" data-testid="select-ai-sort"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="least">Least engaged first</SelectItem>
              <SelectItem value="most">Most engaged first</SelectItem>
            </SelectContent>
          </Select>
          <Select value={chamber} onValueChange={setChamber}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Both chambers</SelectItem>
              <SelectItem value="Senate">Senate</SelectItem>
              <SelectItem value="House">House</SelectItem>
            </SelectContent>
          </Select>
          <Select value={party} onValueChange={setParty}>
            <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any party</SelectItem>
              <SelectItem value="D">Democrats</SelectItem>
              <SelectItem value="R">Republicans</SelectItem>
              <SelectItem value="I">Independents</SelectItem>
            </SelectContent>
          </Select>
          <Select value={state} onValueChange={setState}>
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any state</SelectItem>
              {stateCodes.map((c) => <SelectItem key={c} value={c}>{names[c] ?? c}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a member" className="pl-9" data-testid="input-ai-member" />
          </div>
        </div>
        {!data ? (
          <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : (
          <ul className="divide-y">
            {rows.slice(0, 200).map((m) => (
              <li key={m.bioguideId}>
                <button
                  type="button"
                  onClick={() => setSelected(m)}
                  className={cn("flex w-full items-center gap-3 py-2 text-left hover:bg-muted/50", selected?.bioguideId === m.bioguideId && "bg-primary/5")}
                  data-testid={`member-${m.bioguideId}`}
                >
                  <MemberPhoto url={m.imageUrl} name={m.name} className="h-9 w-9" iconClassName="h-4 w-4 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <span className="truncate">{m.name}</span>
                      {partyChip(m.party)}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {m.chamber === "Senate" ? `Senator, ${names[m.state] ?? m.state}` : `${m.state}-${m.district ?? "AL"}`} ·{" "}
                      {m.sponsored + m.cosponsored === 0 ? "no AI bills yet" : `${m.sponsored} sponsored · ${m.cosponsored} co-sponsored`}
                    </span>
                  </span>
                  <span className="hidden w-32 sm:block">
                    <span className="block h-2 overflow-hidden rounded-sm bg-muted">
                      <span className={cn("block h-full", scoreTone(m.score))} style={{ width: `${m.score}%` }} />
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">{m.band}</span>
                  </span>
                  <span className="w-9 text-right text-lg font-bold tabular-nums">{m.score}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {rows.length > 200 && <p className="mt-2 text-xs text-muted-foreground">Showing 200 of {rows.length}. Filter to see the rest.</p>}
        {data?.method && (
          <p className="mt-4 flex gap-2 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{data.method}</span>
          </p>
        )}
      </div>

      <div className="min-w-0 xl:sticky xl:top-4">
        {selected ? (
          <MemberPanel m={selected} onClose={() => setSelected(null)} stateName={names[selected.state] ?? selected.state} />
        ) : (
          <div className="rounded-lg border bg-card p-5 text-sm text-muted-foreground shadow-sm">
            Pick a member to see how their score adds up, their AI bills, and recent AI coverage.
          </div>
        )}
      </div>
    </div>
  );
}

function MemberPanel({ m, onClose, stateName }: { m: Member; onClose: () => void; stateName: string }) {
  const { data } = useQuery<{ sponsored: BillRow[]; cosponsored: BillRow[] }>({ queryKey: ["/api/ai-affairs/members", m.bioguideId], staleTime: 10 * 60 * 1000 });
  const news = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/ai-affairs/members/${m.bioguideId}/news`, {});
      return (await res.json()) as { items: NewsItem[] };
    },
  });
  useEffect(() => news.reset(), [m.bioguideId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="rounded-lg border bg-card shadow-sm" data-testid="ai-member-panel">
      <div className="flex items-start gap-3 border-b p-5">
        <MemberPhoto url={m.imageUrl} name={m.name} className="h-14 w-14" iconClassName="h-5 w-5 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-lg font-bold leading-tight">{m.name} {partyChip(m.party)}</h2>
          <p className="text-sm text-muted-foreground">{m.chamber === "Senate" ? `Senator, ${stateName}` : `Representative, ${m.state}-${m.district ?? "AL"}`}</p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold tabular-nums leading-none">{m.score}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{m.band}</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close member"><X className="h-4 w-4" /></Button>
      </div>
      <div className="space-y-5 p-5">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat n={m.sponsored} label="AI bills sponsored" />
          <Stat n={m.cosponsored} label="co-sponsored" />
          <Stat n={m.movedOrLaw} label="sponsored that moved" />
        </div>

        <section>
          <SectionHeader title="Recent AI coverage" description="News mentioning this member and AI, searched when you ask." />
          {news.data ? (
            news.data.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent AI coverage found.</p>
            ) : (
              <ul className="space-y-2.5">
                {news.data.items.map((n) => (
                  <li key={n.link}>
                    <a href={n.link} target="_blank" rel="noreferrer" className="group block">
                      <span className="flex items-start gap-1.5 text-sm font-medium group-hover:underline">
                        {n.title}
                        <ExternalLink className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />
                      </span>
                      <span className="block text-xs text-muted-foreground">{[n.source, n.date].filter(Boolean).join(" · ")}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => news.mutate()} disabled={news.isPending} data-testid="button-ai-news">
                {news.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Newspaper className="mr-2 h-4 w-4" />}
                Find recent AI coverage
              </Button>
              {news.error && <p className="mt-2 text-sm text-destructive">{friendlyError(news.error as Error)}</p>}
            </>
          )}
        </section>

        <section>
          <SectionHeader title="AI bills they sponsored" count={data?.sponsored.length ?? null} />
          {!data ? <Skeleton className="h-16 w-full" /> : data.sponsored.length === 0 ? (
            <p className="text-sm text-muted-foreground">None in this Congress.</p>
          ) : (
            <ul className="space-y-3">{data.sponsored.map((b) => <BillItem key={b.id} b={b} compact />)}</ul>
          )}
        </section>
        <section>
          <SectionHeader title="AI bills they co-sponsored" count={data?.cosponsored.length ?? null} />
          {!data ? <Skeleton className="h-16 w-full" /> : data.cosponsored.length === 0 ? (
            <p className="text-sm text-muted-foreground">None in this Congress.</p>
          ) : (
            <ul className="space-y-3">{data.cosponsored.slice(0, 15).map((b) => <BillItem key={b.id} b={b} compact />)}</ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="rounded-md bg-muted/60 px-2 py-2.5">
      <p className="text-xl font-bold tabular-nums">{n}</p>
      <p className="text-[11px] leading-tight text-muted-foreground">{label}</p>
    </div>
  );
}
