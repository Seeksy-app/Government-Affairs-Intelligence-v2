import { useRef, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Panel } from "@/components/workspace";
import { useFirmSetup } from "@/hooks/use-firm-setup";
import { friendlyError } from "@/lib/api-errors";
import { apiRequest } from "@/lib/queryClient";
import { INTENT_LABELS, OBJECTIVE_MAX, OBJECTIVE_MIN, routeEvidence, screenObjective, type MapIntent, type StrategyMap } from "@shared/strategy-map";
import { EXAMPLE_MAP } from "./example-map";
import { EvidenceRail } from "./evidence-rail";
import { ROUTE_TONE, RouteDiagram, type RouteId, type Selection } from "./route-diagram";
import { SaveRouteDialog } from "./save-route-dialog";
import { cn } from "@/lib/utils";

const OWN = "own";
const ROUTE_A: Selection = { kind: "route", route: "A", nodeId: null };

const EXAMPLES: { who: string; text: string }[] = [
  { who: "Military public affairs", text: "Share our published press release about base housing repairs with interested congressional offices." },
  { who: "Congressional staff", text: "Prepare a research memo for my boss about veterans' disability claims." },
  { who: "Government affairs team", text: "Request an introductory meeting with a congressional office about veterans' services." },
];

const OTHER_GOALS: { title: string; question: string; text: string }[] = [
  { title: "Find information", question: "What is the next legislative milestone?", text: "What is the next legislative milestone for veterans' disability claims?" },
  { title: "Track an event", question: "What is officially scheduled, and when?", text: "What hearings are officially scheduled about veterans' disability claims, and when?" },
  { title: "Prepare a meeting", question: "What information should we bring?", text: "Prepare for a meeting about veterans' disability claims: what information should we bring?" },
];

/** Kept by the page, so switching to another Strategy tool and back loses nothing. In memory only. */
export type StrategyMapState = { objective: string; scope: string; map: StrategyMap | null; selected: Selection };
export const EMPTY_MAP_STATE: StrategyMapState = { objective: "", scope: OWN, map: null, selected: ROUTE_A };

export function StrategyMapView({
  state,
  setState,
  switcher,
}: {
  state: StrategyMapState;
  setState: (update: (s: StrategyMapState) => StrategyMapState) => void;
  switcher: ReactNode;
}) {
  const { objective, scope, map, selected } = state;
  const { data: setup } = useFirmSetup();
  const [blocked, setBlocked] = useState<string | null>(null);
  const [saving, setSaving] = useState<{ map: StrategyMap; routeId: RouteId } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const results = useRef<HTMLHeadingElement>(null);
  const rail = useRef<HTMLDivElement>(null);

  const build = useMutation({
    mutationFn: async (req: { objective: string; intent?: MapIntent; firmClientId: string | null }): Promise<StrategyMap> =>
      (await apiRequest("POST", "/api/strategy/map", req)).json(),
    onSuccess: (next) => {
      // Open where there is something to read: the first route with evidence.
      const first = next.routes.find((r) => routeEvidence(r).length > 0) ?? next.routes[0];
      setState((s) => ({ ...s, map: next, selected: { kind: "route", route: first.id, nodeId: null } }));
      requestAnimationFrame(() => results.current?.focus({ preventScroll: true }));
    },
  });

  const run = (text: string, intent?: MapIntent) => {
    // One at a time, so a slower, older answer can't replace a newer one.
    if (build.isPending) return;
    const goal = text.trim();
    // Checked here first, so text that shouldn't leave this computer doesn't.
    const reason = screenObjective(goal);
    setBlocked(reason);
    build.reset();
    if (reason || goal.length < OBJECTIVE_MIN) return;
    build.mutate({ objective: goal, intent, firmClientId: scope === OWN ? null : scope });
  };

  const useText = (text: string) => {
    setState((s) => ({ ...s, objective: text }));
    setBlocked(null);
    if (!build.isPending) build.reset();
    input.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    input.current?.focus({ preventScroll: true });
  };

  const select = (next: Selection) => {
    setState((s) => ({ ...s, selected: next }));
    // On narrower screens the evidence sits below the map: take the reader to it.
    requestAnimationFrame(() => {
      const el = rail.current;
      if (el && el.getBoundingClientRect().top > window.innerHeight - 160) el.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  };

  const clients = setup?.clients ?? [];
  const shown = map ?? { ...EXAMPLE_MAP, start: { ...EXAMPLE_MAP.start, title: setup?.firmName ?? EXAMPLE_MAP.start.title } };
  const example = !map;
  const outdated = !!map && !build.isPending && (objective.trim() !== map.objective || (scope === OWN ? null : scope) !== map.workspace.firmClientId);
  const savingRoute = saving?.map.routes.find((r) => r.id === saving.routeId);
  const error = blocked ?? (build.isError ? friendlyError(build.error) : null);

  return (
    <div>
      <form
        className="rounded-lg border bg-card px-[17px] py-[14px]"
        onSubmit={(e) => {
          e.preventDefault();
          run(objective);
        }}
        data-testid="form-objective"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <label htmlFor="strategy-objective" className="text-[11px] font-bold uppercase tracking-[0.4px] text-muted-foreground">
            Your objective
          </label>
          <div className="flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground" data-testid="map-workspace">
            <span className="shrink-0">Working for</span>
            {clients.length > 0 ? (
              <Select value={scope} onValueChange={(v) => setState((s) => ({ ...s, scope: v }))} disabled={build.isPending}>
                <SelectTrigger className="h-8 min-w-0 max-w-[260px] text-[12px] font-semibold text-foreground" aria-label="Working for" data-testid="select-map-workspace">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={OWN}>{setup?.firmName ?? "Our own office"} (our own office)</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <span className="truncate font-semibold text-foreground">{setup?.firmName ?? "Our own office"}</span>
            )}
          </div>
        </div>
        <div className="flex items-stretch gap-[15px] max-[760px]:flex-col">
          <textarea
            id="strategy-objective"
            ref={input}
            rows={1}
            value={objective}
            maxLength={OBJECTIVE_MAX}
            onChange={(e) => {
              const text = e.target.value;
              setState((s) => ({ ...s, objective: text }));
              setBlocked(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                run(objective);
              }
            }}
            placeholder="Request an introductory meeting with a congressional office about veterans' services."
            aria-describedby="objective-help"
            aria-invalid={!!error || undefined}
            className="min-h-[52px] w-full [field-sizing:content] flex-1 resize-y rounded-md border border-input bg-background px-3.5 py-3 text-[16px] leading-[26px] placeholder:text-muted-foreground max-[760px]:min-h-[88px]"
            data-testid="input-objective"
          />
          <Button type="submit" className="h-[40px] shrink-0 self-center px-6 text-[13px] max-[760px]:w-full" disabled={build.isPending || objective.trim().length < OBJECTIVE_MIN} data-testid="button-map-options">
            {build.isPending && <Loader2 className="animate-spin" />}
            {build.isPending ? "Mapping…" : "Map my options"}
          </Button>
        </div>
        {error && (
          <p className="mt-2 text-[13px] font-medium text-destructive" role="alert" data-testid="text-objective-error">
            {error}
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-muted-foreground">
          <p id="objective-help">Public information only. Don't enter classified, CUI or operational details.</p>
          <span className="flex flex-wrap items-center gap-x-1 gap-y-1" role="group" aria-label="Example objectives">
            <span>Try an example:</span>
            {EXAMPLES.map((e) => (
              <button key={e.who} type="button" onClick={() => useText(e.text)} className="rounded px-1.5 py-1 font-semibold text-primary hover:underline" data-testid={`example-${e.who.toLowerCase().replace(/\s+/g, "-")}`}>
                {e.who}
              </button>
            ))}
          </span>
        </div>
      </form>

      <div className="mb-[13px] mt-[17px] flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <h2 ref={results} tabIndex={-1} className="text-[20px] font-bold tracking-[-0.3px] !outline-none">
            {example ? "Recommended routes" : "Routes to compare"}
          </h2>
          <span className="rounded bg-[#faecd8] px-2 py-1 text-[11px] font-bold uppercase tracking-[0.3px] text-[#8a551a] dark:bg-amber-400/15 dark:text-amber-200" data-testid="badge-map-status">
            {example ? "Illustrative only" : "Possible, not confirmed"}
          </span>
        </div>
        {switcher}
      </div>

      {map && (
        <div className="mb-3 space-y-1.5 text-[13px] text-muted-foreground" data-testid="map-reading">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>We read this as:</span>
            <Select value={map.intent} onValueChange={(v) => run(map.objective, v as MapIntent)} disabled={build.isPending || outdated}>
              <SelectTrigger className="h-8 w-auto gap-1.5 text-[12px] font-semibold text-foreground" aria-label="Kind of goal" data-testid="select-map-intent">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(INTENT_LABELS) as MapIntent[]).map((i) => (
                  <SelectItem key={i} value={i}>{INTENT_LABELS[i]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span>
              about <strong className="font-semibold text-foreground">{map.topic}</strong>, for <strong className="font-semibold text-foreground">{map.workspace.name}</strong>. Matched by keyword, so check each record.
            </span>
          </p>
          {map.limits.map((l) => (
            <p key={l} className="font-medium text-foreground" data-testid="map-limit">{l}</p>
          ))}
          {outdated && (
            <p role="status" className="font-medium text-foreground" data-testid="map-outdated">
              You've changed the objective or who it's for. These routes are for “{map.objective}”. Map again to update them.
            </p>
          )}
        </div>
      )}

      {build.isPending ? (
        <Panel className="p-5" testId="map-loading">
          <p className="mb-4 text-[14px] font-medium" role="status">
            Checking Congress.gov, GovInfo, committee calendars, agency releases and your contacts…
          </p>
          <Skeleton className="h-[320px] w-full" />
        </Panel>
      ) : (
        <div className="grid items-start gap-4 min-[1440px]:grid-cols-[minmax(0,1fr)_minmax(340px,396px)] min-[1440px]:grid-rows-[auto_1fr]">
          <Panel testId="panel-route-map">
            <RouteDiagram map={shown} example={example} selected={selected} onSelect={select} />
          </Panel>
          <div ref={rail} className="min-w-0 scroll-mt-20 min-[1440px]:row-span-2">
            <Panel testId="panel-evidence">
              <EvidenceRail map={shown} example={example} selected={selected} onSave={(routeId) => map && setSaving({ map, routeId })} />
            </Panel>
          </div>
          {map && (
            <Panel testId="panel-compare-routes">
              <h3 className="border-b px-[17px] py-[13px] text-[16px] font-bold">Compare the routes</h3>
              <ul className="divide-y">
                {map.routes.map((r) => {
                  const open = r.nodes.filter((n) => n.status !== "found");
                  const count = routeEvidence(r).length;
                  return (
                    <li key={r.id} className="grid gap-x-6 gap-y-2 px-[17px] py-3 text-[13px] min-[900px]:grid-cols-[1.1fr_1fr_1.3fr_1.6fr]" data-testid={`compare-${r.id}`}>
                      <button type="button" onClick={() => select({ kind: "route", route: r.id, nodeId: null })} className={cn("self-start text-left font-bold hover:underline", ROUTE_TONE[r.id].text)}>
                        {r.id}. {r.name}
                      </button>
                      <p>
                        <span className="block text-[12px] text-muted-foreground">Evidence</span>
                        {count === 0 ? (r.nodes.some((n) => n.status === "unavailable") ? "Source unavailable" : "None found") : `${count} ${count === 1 ? "record" : "records"}`}
                      </p>
                      <p>
                        <span className="block text-[12px] text-muted-foreground">Still open</span>
                        {open.length ? open.map((n) => n.title).join(", ") : "Confirm each record"}
                      </p>
                      <p>
                        <span className="block text-[12px] text-muted-foreground">Next action</span>
                        {r.nextAction}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </div>
      )}

      <h2 className="mb-3 mt-5 text-[18px] font-bold tracking-[-0.2px]">Other goals</h2>
      <div className="grid gap-4 min-[760px]:grid-cols-3">
        {OTHER_GOALS.map((g) => (
          <button
            key={g.title}
            type="button"
            onClick={() => useText(g.text)}
            className="min-h-[84px] rounded-lg border bg-card px-[17px] py-3 text-left transition-colors hover:border-primary/60"
            data-testid={`goal-${g.title.toLowerCase().replace(/\s+/g, "-")}`}
          >
            <span className="block text-[15px] font-bold">{g.title}</span>
            <span className="mt-1 block text-[13px] text-muted-foreground">{g.question}</span>
          </button>
        ))}
      </div>

      <p className="mt-6 text-[12px] text-muted-foreground" data-testid="map-footnote">
        {map
          ? `Checked ${new Date(map.checkedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" })} ET. Official records and your own contacts only. Nothing here confirms a relationship, a meeting or who will attend.`
          : "Example only: roles, not real people. No actual contacts, dates, relationships or availability are shown."}
      </p>

      {saving && savingRoute && <SaveRouteDialog map={saving.map} route={savingRoute} onClose={() => setSaving(null)} />}
    </div>
  );
}
