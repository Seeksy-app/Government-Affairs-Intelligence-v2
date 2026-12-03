import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowRight, Briefcase, CloudLightning, ExternalLink, Loader2, MapPin, MessageCircleQuestion, ScrollText, Users, X,
} from "lucide-react";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MemberPhoto } from "@/lib/member-photos";
import { useAskBrief } from "@/components/briefs/ask-box";
import { cn } from "@/lib/utils";

// ─── Types (server/services/state-map.ts) ────────────────────────────────────

interface StateSummary {
  senate: string[];
  house: { D: number; R: number; I: number };
  staff: number;
  bills: number;
  contacts: number;
  disasters: number;
  alerts: number;
  yours: boolean;
}
interface StateMapData {
  updatedAt: string;
  states: Record<string, StateSummary>;
  sourcesOk: { roster: boolean; fema: boolean };
}
interface DelegationMember {
  bioguideId: string;
  name: string;
  party: string;
  chamber: "Senate" | "House";
  district: number | null;
  imageUrl: string | null;
  url: string;
}
interface StateDetail {
  code: string;
  name: string;
  yours: boolean;
  senate: DelegationMember[];
  house: DelegationMember[];
  staff: number;
  bills: Array<{ id: string; label: string; title: string | null; status: string | null; latestAction: string | null; latestActionDate: string | null; url: string; level: "state" | "federal" }>;
  contacts: Array<{ id: string; name: string; title: string | null; organization: string | null; imageUrl: string | null }>;
  contactsTotal: number;
  disasters: Array<{ id: string; typeLabel: string; incident: string; title: string; date: string; url: string }>;
  alerts: Array<{ id: string; kind: string; title: string; detail: string; impact: string; url: string; source: string }>;
  legiscanAttribution: string | null;
}
interface Geometry {
  width: number;
  height: number;
  states: Array<{ code: string; name: string; d: string; label: [number, number] }>;
}

// ─── Map modes ───────────────────────────────────────────────────────────────

type Mode = "work" | "delegation" | "disasters" | "alerts" | "staff";

const MODES: Array<{ key: Mode; label: string; blurb: string }> = [
  { key: "work", label: "Your work", blurb: "Bills you track and contacts you have in each state. Outlined states are the ones you chose at onboarding." },
  { key: "delegation", label: "Senate delegation", blurb: "Party of each state's two senators. Purple means one of each." },
  { key: "disasters", label: "Disasters (12 mo)", blurb: "FEMA disaster, emergency and fire declarations in the last 12 months. These drive supplemental funding fights." },
  { key: "alerts", label: "Alerts now", blurb: "Severe weather, tropical warnings and new FEMA declarations right now. Members may be home, not voting." },
  { key: "staff", label: "Hill staff", blurb: "Staff in the staff directory who work for each state's delegation." },
];

const SMALL_STATES = ["VT", "NH", "MA", "RI", "CT", "NJ", "DE", "MD", "DC"];

// Sequential steps over the card background (works in light and dark).
const BLUE_STEPS = ["rgba(7,138,203,0.16)", "rgba(7,138,203,0.32)", "rgba(7,138,203,0.5)", "rgba(7,138,203,0.7)", "rgba(7,138,203,0.92)"];
const AMBER_STEPS = ["rgba(217,119,6,0.2)", "rgba(217,119,6,0.38)", "rgba(217,119,6,0.56)", "rgba(217,119,6,0.74)", "rgba(217,119,6,0.92)"];
const PARTY_FILL = { D: "#3B6FB6", R: "#B4524A", split: "#8A68A8" };
const EMPTY_FILL = "hsl(var(--muted))";

function metric(mode: Mode, s: StateSummary | undefined): number {
  if (!s) return 0;
  switch (mode) {
    case "work": return s.bills + s.contacts;
    case "disasters": return s.disasters;
    case "alerts": return s.alerts;
    case "staff": return s.staff;
    default: return 0;
  }
}

function senateKind(s: StateSummary | undefined): "D" | "R" | "split" | null {
  if (!s || s.senate.length === 0) return null;
  // Independents (King, Sanders) caucus with Democrats.
  const sides = new Set(s.senate.map((p) => (p === "R" ? "R" : "D")));
  return sides.size > 1 ? "split" : (Array.from(sides)[0] as "D" | "R");
}

function stepOf(v: number, max: number): number {
  if (v <= 0 || max <= 0) return -1;
  // Square root so one huge state (California's staff) doesn't wash out the rest.
  return Math.min(4, Math.floor((Math.sqrt(v) / Math.sqrt(max)) * 4.999));
}

function fillFor(mode: Mode, s: StateSummary | undefined, max: number): string {
  if (mode === "delegation") {
    const k = senateKind(s);
    return k ? PARTY_FILL[k] : EMPTY_FILL;
  }
  const step = stepOf(metric(mode, s), max);
  if (step < 0) return mode === "work" && s?.yours ? BLUE_STEPS[0] : EMPTY_FILL;
  return (mode === "alerts" ? AMBER_STEPS : BLUE_STEPS)[step];
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

function describe(mode: Mode, s: StateSummary | undefined): string {
  if (!s) return "";
  switch (mode) {
    case "work": {
      const parts = [plural(s.bills, "tracked bill"), plural(s.contacts, "contact")];
      return parts.join(" · ") + (s.yours ? " · your state" : "");
    }
    case "delegation": {
      const sen = s.senate.length ? `Senate ${s.senate.join("–")}` : "No senators";
      const h = s.house;
      const house = [h.R && `${h.R} R`, h.D && `${h.D} D`, h.I && `${h.I} I`].filter(Boolean).join(" · ");
      return house ? `${sen} · House ${house}` : sen;
    }
    case "disasters": return plural(s.disasters, "FEMA declaration");
    case "alerts": return s.alerts ? plural(s.alerts, "active alert") : "No active alerts";
    case "staff": return plural(s.staff, "staffer");
  }
}

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";

// ─── Page ────────────────────────────────────────────────────────────────────

export default function StateMapPage() {
  const search = useSearch();
  const initial = new URLSearchParams(search);
  const [mode, setMode] = useState<Mode>(() => {
    const m = initial.get("view") as Mode | null;
    return m && MODES.some((x) => x.key === m) ? m : "work";
  });
  const [selected, setSelected] = useState<string | null>(() => initial.get("s")?.toUpperCase() ?? null);
  const [hover, setHover] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Keep the view and state in the address so a link opens the same thing.
  useEffect(() => {
    const p = new URLSearchParams();
    if (mode !== "work") p.set("view", mode);
    if (selected) p.set("s", selected);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }, [mode, selected]);

  const { data: geo } = useQuery<Geometry>({ queryKey: ["/maps/us-states.json"], staleTime: Infinity });
  const { data: map, isLoading } = useQuery<StateMapData>({ queryKey: ["/api/state-map"], staleTime: 5 * 60 * 1000 });

  const max = useMemo(() => {
    if (!map) return 0;
    return Math.max(0, ...Object.values(map.states).map((s) => metric(mode, s)));
  }, [map, mode]);

  const names = useMemo(() => Object.fromEntries((geo?.states ?? []).map((s) => [s.code, s.name])), [geo]);

  const pick = (code: string) => {
    setSelected((cur) => (cur === code ? null : code));
    // On narrow screens the panel sits under the map.
    if (window.innerWidth < 1280) setTimeout(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const totals = useMemo(() => {
    if (!map) return null;
    const all = Object.values(map.states);
    return {
      bills: all.reduce((n, s) => n + s.bills, 0),
      withWork: all.filter((s) => s.bills + s.contacts > 0).length,
      disasters: all.reduce((n, s) => n + s.disasters, 0),
      alerting: all.filter((s) => s.alerts > 0).length,
    };
  }, [map]);

  const stats: HeaderStat[] | undefined = totals
    ? [
        { label: `${plural(totals.withWork, "state")} with your work`, tone: "primary" },
        { label: `${plural(totals.disasters, "FEMA declaration")} this year` },
        { label: totals.alerting ? `${plural(totals.alerting, "state")} under alerts now` : "No severe alerts now" },
      ]
    : undefined;

  const modeInfo = MODES.find((m) => m.key === mode)!;
  const shown = hover ?? selected;

  return (
    <PageShell>
      <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
        <PageHeader
          variant="band"
          icon="access"
          eyebrow="Legislation"
          title="State Map"
          description="Click a state to see who represents it, what you track and who you know there, and what's hitting it right now."
          stats={stats}
        >
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1" aria-label="Map view">
            {MODES.map((m) => (
              <TabsTrigger key={m.key} value={m.key} className={BAND_TAB} data-testid={`tab-map-${m.key}`}>
                {m.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </PageHeader>
      </Tabs>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="min-w-0 rounded-lg border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-1">
            <p className="max-w-2xl text-sm text-muted-foreground">{modeInfo.blurb}</p>
            <p className="min-h-5 text-sm font-semibold text-foreground" aria-live="polite">
              {shown && map ? (
                <>
                  {names[shown] ?? shown}
                  <span className="font-normal text-muted-foreground"> — {describe(mode, map.states[shown])}</span>
                </>
              ) : (
                <span className="font-normal text-muted-foreground">Hover or click a state</span>
              )}
            </p>
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <div className="relative min-w-0 flex-1">
              {!geo ? (
                <Skeleton className="aspect-[975/610] w-full" />
              ) : (
                <svg
                  viewBox={`0 0 ${geo.width} ${geo.height}`}
                  className="h-auto w-full select-none"
                  role="group"
                  aria-label="Map of the United States"
                  data-testid="state-map-svg"
                >
                  {geo.states.map((st) => {
                    const s = map?.states[st.code];
                    const isSel = selected === st.code;
                    return (
                      <path
                        key={st.code}
                        d={st.d}
                        fill={map ? fillFor(mode, s, max) : EMPTY_FILL}
                        stroke={isSel ? "#14253D" : "hsl(var(--card))"}
                        strokeWidth={isSel ? 2.5 : 1}
                        strokeLinejoin="round"
                        className={cn(
                          "cursor-pointer outline-none transition-[filter,fill] duration-150 hover:brightness-90 focus-visible:brightness-90 dark:hover:brightness-125",
                          isSel && "dark:stroke-white",
                        )}
                        tabIndex={0}
                        role="button"
                        aria-label={`${st.name}${s ? `: ${describe(mode, s)}` : ""}`}
                        aria-pressed={isSel}
                        onMouseEnter={() => setHover(st.code)}
                        onMouseLeave={() => setHover((h) => (h === st.code ? null : h))}
                        onFocus={() => setHover(st.code)}
                        onBlur={() => setHover((h) => (h === st.code ? null : h))}
                        onClick={() => pick(st.code)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            pick(st.code);
                          }
                        }}
                        data-state={st.code}
                      />
                    );
                  })}
                  {/* "Your states" ring in the Your work view. */}
                  {mode === "work" &&
                    geo.states
                      .filter((st) => map?.states[st.code]?.yours)
                      .map((st) => (
                        <path
                          key={`y-${st.code}`}
                          d={st.d}
                          fill="none"
                          stroke="#078ACB"
                          strokeWidth={2}
                          strokeDasharray="5 3"
                          pointerEvents="none"
                        />
                      ))}
                  {geo.states
                    .filter((st) => !SMALL_STATES.includes(st.code))
                    .map((st) => {
                      const dark = map ? isDarkFill(fillFor(mode, map.states[st.code], max)) : false;
                      return (
                        <text
                          key={`t-${st.code}`}
                          x={st.label[0] + (LABEL_NUDGE[st.code]?.[0] ?? 0)}
                          y={st.label[1] + (LABEL_NUDGE[st.code]?.[1] ?? 0)}
                          textAnchor="middle"
                          dominantBaseline="central"
                          pointerEvents="none"
                          className={cn("text-[11px] font-semibold", dark ? "fill-white" : "fill-foreground/70")}
                        >
                          {st.code}
                        </text>
                      );
                    })}
                </svg>
              )}
              {isLoading && (
                <div className="absolute right-2 top-2 flex items-center gap-1.5 rounded-md bg-card/90 px-2 py-1 text-xs text-muted-foreground shadow-sm">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading data
                </div>
              )}
            </div>

            {/* The small Northeast states are hard to hit on the map. */}
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-9 lg:w-[104px] lg:grid-cols-1" aria-label="Small states">
              {SMALL_STATES.map((code) => {
                const s = map?.states[code];
                const fill = map ? fillFor(mode, s, max) : EMPTY_FILL;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => pick(code)}
                    onMouseEnter={() => setHover(code)}
                    onMouseLeave={() => setHover((h) => (h === code ? null : h))}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2 py-1 text-left text-xs font-semibold transition-colors hover:bg-muted",
                      selected === code && "border-[#14253D] ring-1 ring-[#14253D] dark:border-white dark:ring-white",
                    )}
                    data-testid={`button-state-${code}`}
                  >
                    <span className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-border" style={{ background: fill }} aria-hidden />
                    {code}
                    {mode !== "delegation" && s && metric(mode, s) > 0 && (
                      <span className="ml-auto tabular-nums font-normal text-muted-foreground">{metric(mode, s).toLocaleString()}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <Legend mode={mode} max={max} />
          <p className="mt-3 text-xs text-muted-foreground">
            Sources: Congress.gov member roster, the staff directory, your tracked bills and contacts, FEMA declarations and
            National Weather Service alerts.
            {map && !map.sourcesOk.fema && " FEMA's feed didn't answer just now; disaster counts may be incomplete."}
            {map && !map.sourcesOk.roster && " The Congress.gov roster didn't load; delegations will fill in shortly."}
          </p>
        </div>

        <div ref={panelRef} className="min-w-0 scroll-mt-4 xl:sticky xl:top-4">
          {selected ? (
            <StatePanel code={selected} onClose={() => setSelected(null)} />
          ) : (
            <TopStates mode={mode} map={map} names={names} onPick={pick} />
          )}
        </div>
      </div>
    </PageShell>
  );
}

// Albers centroids that land on a coast or a neighbour.
const LABEL_NUDGE: Record<string, [number, number]> = {
  FL: [12, 6], LA: [-8, 0], MI: [10, 18], KY: [4, 2], HI: [6, 4], ID: [0, 12], CA: [-6, 0], VA: [4, 2],
};

function isDarkFill(fill: string): boolean {
  if (fill in REVERSE_PARTY) return true;
  const m = fill.match(/,(0\.\d+)\)$/);
  return !!m && Number(m[1]) >= 0.6;
}
const REVERSE_PARTY: Record<string, true> = { [PARTY_FILL.D]: true, [PARTY_FILL.R]: true, [PARTY_FILL.split]: true };

function Legend({ mode, max }: { mode: Mode; max: number }) {
  if (mode === "delegation") {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <LegendSwatch color={PARTY_FILL.D} label="Two Democrats (or independents who caucus with them)" />
        <LegendSwatch color={PARTY_FILL.R} label="Two Republicans" />
        <LegendSwatch color={PARTY_FILL.split} label="Split" />
      </div>
    );
  }
  const steps = mode === "alerts" ? AMBER_STEPS : BLUE_STEPS;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      <LegendSwatch color={EMPTY_FILL} label="None" />
      <span className="flex items-center gap-1.5">
        <span>Fewer</span>
        <span className="flex overflow-hidden rounded-sm ring-1 ring-border">
          {steps.map((c) => (
            <span key={c} className="h-3 w-6" style={{ background: c }} />
          ))}
        </span>
        <span>More{max > 0 ? ` (up to ${max.toLocaleString()})` : ""}</span>
      </span>
      {mode === "work" && (
        <span className="flex items-center gap-1.5">
          <svg width="22" height="12" aria-hidden>
            <rect x="1" y="1" width="20" height="10" rx="2" fill="none" stroke="#078ACB" strokeWidth="2" strokeDasharray="5 3" />
          </svg>
          Your states
        </span>
      )}
    </div>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-3 w-3 rounded-sm ring-1 ring-border" style={{ background: color }} aria-hidden />
      {label}
    </span>
  );
}

// ─── Right column before a state is picked ───────────────────────────────────

function TopStates({
  mode,
  map,
  names,
  onPick,
}: {
  mode: Mode;
  map: StateMapData | undefined;
  names: Record<string, string>;
  onPick: (code: string) => void;
}) {
  const rows = useMemo(() => {
    if (!map) return [];
    const entries = Object.entries(map.states);
    if (mode === "delegation") {
      return entries
        .filter(([, s]) => senateKind(s) === "split")
        .map(([code, s]) => ({ code, value: 0, text: describe("delegation", s) }))
        .sort((a, b) => a.code.localeCompare(b.code));
    }
    return entries
      .map(([code, s]) => ({ code, value: metric(mode, s), text: describe(mode, s) }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [map, mode]);

  const title =
    mode === "work" ? "Where your work is" :
    mode === "delegation" ? "Split Senate delegations" :
    mode === "disasters" ? "Most disaster declarations" :
    mode === "alerts" ? "Under alerts right now" : "Largest Hill delegations";

  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <SectionHeader title={title} description="Pick a state on the map, or one below, for the full picture." />
      {!map ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyHint mode={mode} />
      ) : (
        <ol className="divide-y">
          {rows.map((r, i) => (
            <li key={r.code}>
              <button
                type="button"
                onClick={() => onPick(r.code)}
                className="flex w-full items-center gap-3 py-2 text-left hover:text-primary"
                data-testid={`top-state-${r.code}`}
              >
                <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{names[r.code] ?? r.code}</span>
                  <span className="block truncate text-xs text-muted-foreground">{r.text}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-5 rounded-md bg-muted/60 p-3 text-sm">
        <p className="font-semibold">Ways to use it</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
          <li>A client calls about Texas: who represents them, what you track there, who you know.</li>
          <li>Planning a fly-in: the whole delegation with photos, and their staff one click away.</li>
          <li>A storm or disaster: which delegations will push for aid, and who may miss votes.</li>
          <li>Gaps: states where you track bills but don't know anyone yet.</li>
        </ul>
      </div>
    </div>
  );
}

function EmptyHint({ mode }: { mode: Mode }) {
  if (mode === "work") {
    return (
      <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
        <p>Nothing on the map yet. Track a bill or add a contact with a state and it shows up here.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline"><Link href="/bills">Track a bill</Link></Button>
          <Button asChild size="sm" variant="outline"><Link href="/contacts">Add a contact</Link></Button>
        </div>
      </div>
    );
  }
  if (mode === "alerts") return <p className="text-sm text-muted-foreground">No severe weather or new declarations right now.</p>;
  return <p className="text-sm text-muted-foreground">Nothing to show for this view right now.</p>;
}

// ─── One state ───────────────────────────────────────────────────────────────

const HOUSE_PREVIEW = 8;

function partyChip(p: string) {
  const cls =
    p === "D" ? "bg-[#3B6FB6]/12 text-[#2F5E9E] dark:text-[#8FB4E8]" :
    p === "R" ? "bg-[#B4524A]/12 text-[#9A443D] dark:text-[#E29A93]" :
    "bg-muted text-muted-foreground";
  return <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-bold", cls)}>{p}</span>;
}

function StatePanel({ code, onClose }: { code: string; onClose: () => void }) {
  const { data, isLoading, isError } = useQuery<StateDetail>({ queryKey: ["/api/state-map", code], staleTime: 5 * 60 * 1000 });
  const [allHouse, setAllHouse] = useState(false);
  const [allDisasters, setAllDisasters] = useState(false);
  const ask = useAskBrief();
  useEffect(() => {
    setAllHouse(false);
    setAllDisasters(false);
  }, [code]);

  if (isLoading || !data) {
    return (
      <div className="rounded-lg border bg-card p-5 shadow-sm">
        {isError ? (
          <p className="text-sm text-muted-foreground">Couldn't load this state. Try again in a minute.</p>
        ) : (
          <div className="space-y-3">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}
      </div>
    );
  }

  const house = allHouse ? data.house : data.house.slice(0, HOUSE_PREVIEW);
  const split = (["R", "D", "I"] as const)
    .map((p) => [p, data.house.filter((m) => (p === "I" ? m.party !== "R" && m.party !== "D" : m.party === p)).length] as const)
    .filter(([, n]) => n > 0)
    .map(([p, n]) => `${n} ${p}`)
    .join(" · ");
  const disasters = allDisasters ? data.disasters : data.disasters.slice(0, 5);
  const question = `Is anything happening in ${data.name} this week (federal action, state legislation, or disasters) that our clients should be worried about?`;

  return (
    <div className="rounded-lg border bg-card shadow-sm" data-testid="state-panel">
      <div className="flex items-start justify-between gap-3 border-b p-5">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-[22px] font-bold leading-tight tracking-tight">
            {data.name}
            {data.yours && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">Your state</span>
            )}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.senate.length > 0 ? `${data.senate.length} senators` : "No senators"} · {plural(data.house.length, "House seat")}
            {split && ` (${split})`}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close state" data-testid="button-close-state">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="space-y-6 p-5">
        <Button
          className="w-full justify-start bg-[#078ACB] text-white hover:bg-[#067AB4]"
          onClick={() => ask.mutate({ question })}
          disabled={ask.isPending}
          data-testid="button-ask-state"
        >
          {ask.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MessageCircleQuestion className="mr-2 h-4 w-4" />}
          Should I be worried about {data.name}?
        </Button>

        {data.alerts.length > 0 && (
          <section>
            <SectionHeader title={<span className="flex items-center gap-2"><CloudLightning className="h-4 w-4 text-amber-600" />Right now</span>} count={data.alerts.length} />
            <ul className="space-y-2">
              {data.alerts.map((a) => (
                <li key={a.id} className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3">
                  <a href={a.url} target="_blank" rel="noreferrer" className="text-sm font-semibold hover:underline">{a.title}</a>
                  <p className="mt-0.5 text-xs text-muted-foreground">{a.impact}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <SectionHeader title="Delegation" count={data.senate.length + data.house.length} />
          {data.senate.length + data.house.length === 0 ? (
            <p className="text-sm text-muted-foreground">The Congress.gov roster isn't loaded yet. Check back in a minute.</p>
          ) : (
            <>
              {data.senate.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.senate.map((m) => (
                    <a
                      key={m.bioguideId}
                      href={m.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-3 rounded-md border p-2.5 hover:bg-muted/60"
                    >
                      <MemberPhoto url={m.imageUrl} name={m.name} className="h-12 w-12" iconClassName="h-5 w-5 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{m.name}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">Senator {partyChip(m.party)}</span>
                      </span>
                    </a>
                  ))}
                </div>
              )}
              {data.house.length > 0 && (
                <ul className="mt-3 divide-y">
                  {house.map((m) => (
                    <li key={m.bioguideId}>
                      <a href={m.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 py-1.5 hover:text-primary">
                        <MemberPhoto url={m.imageUrl} name={m.name} className="h-9 w-9" iconClassName="h-4 w-4 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate text-sm">{m.name}</span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                          {m.district ? `${data.code}-${m.district}` : "At large"}
                        </span>
                        {partyChip(m.party)}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {data.house.length > HOUSE_PREVIEW && (
                <Button variant="ghost" size="sm" className="mt-1 px-0 text-primary" onClick={() => setAllHouse((v) => !v)}>
                  {allHouse ? "Show fewer" : `Show all ${data.house.length} House members`}
                </Button>
              )}
            </>
          )}
          {data.staff > 0 && (
            <Link
              href={`/staffers?state=${data.code}`}
              className="mt-3 flex items-center gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm hover:text-primary"
              data-testid="link-state-staff"
            >
              <Briefcase className="h-4 w-4 text-muted-foreground" />
              <span className="flex-1">{plural(data.staff, "staffer")} work for this delegation</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </section>

        <section>
          <SectionHeader title={<span className="flex items-center gap-2"><ScrollText className="h-4 w-4 text-muted-foreground" />Your bills here</span>} count={data.bills.length} />
          {data.bills.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              You aren't tracking any {data.name} bills or bills from its delegation.{" "}
              <Link href="/bills" className="font-medium text-primary hover:underline">Track one</Link>
            </p>
          ) : (
            <ul className="space-y-2">
              {data.bills.map((b) => (
                <li key={b.id} className="rounded-md border p-3">
                  <div className="flex items-center gap-2">
                    <a href={b.url} target="_blank" rel="noreferrer" className="text-sm font-semibold hover:underline">{b.label}</a>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {b.level === "state" ? "State" : "Federal · sponsor from here"}
                    </span>
                    {b.status && <span className="ml-auto text-xs text-muted-foreground">{b.status}</span>}
                  </div>
                  {b.title && <p className="mt-1 line-clamp-2 text-sm text-foreground/80">{b.title}</p>}
                  {b.latestAction && (
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                      {b.latestActionDate ? `${b.latestActionDate}: ` : ""}{b.latestAction}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {data.legiscanAttribution && <p className="mt-2 text-[11px] text-muted-foreground">{data.legiscanAttribution}</p>}
        </section>

        <section>
          <SectionHeader title={<span className="flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground" />Your contacts here</span>} count={data.contactsTotal} />
          {data.contactsTotal === 0 ? (
            <p className="text-sm text-muted-foreground">
              No contacts in {data.name} yet.{" "}
              <Link href="/contacts" className="font-medium text-primary hover:underline">Add one</Link>
            </p>
          ) : (
            <ul className="divide-y">
              {data.contacts.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-1.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#14253D] text-[11px] font-bold text-white">
                    {c.imageUrl ? <img src={c.imageUrl} alt="" className="h-full w-full object-cover object-top" referrerPolicy="no-referrer" /> : initials(c.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{c.name}</span>
                    {(c.title || c.organization) && (
                      <span className="block truncate text-xs text-muted-foreground">{[c.title, c.organization].filter(Boolean).join(", ")}</span>
                    )}
                  </span>
                </li>
              ))}
              {data.contactsTotal > data.contacts.length && (
                <li className="pt-2">
                  <Link href="/contacts" className="text-sm font-medium text-primary hover:underline">
                    See all {data.contactsTotal} in Contacts
                  </Link>
                </li>
              )}
            </ul>
          )}
        </section>

        <section>
          <SectionHeader
            title={<span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-muted-foreground" />Disasters, last 12 months</span>}
            count={data.disasters.length}
          />
          {data.disasters.length === 0 ? (
            <p className="text-sm text-muted-foreground">No FEMA declarations for {data.name} in the last year.</p>
          ) : (
            <ul className="divide-y">
              {disasters.map((d) => (
                <li key={d.id} className="py-2">
                  <a href={d.url} target="_blank" rel="noreferrer" className="group flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium group-hover:underline">{d.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {d.typeLabel} · {d.incident} · {formatDate(d.date)}
                      </span>
                    </span>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
                  </a>
                </li>
              ))}
            </ul>
          )}
          {data.disasters.length > 5 && (
            <Button variant="ghost" size="sm" className="mt-1 px-0 text-primary" onClick={() => setAllDisasters((v) => !v)}>
              {allDisasters ? "Show fewer" : `Show all ${data.disasters.length}`}
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

function formatDate(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
