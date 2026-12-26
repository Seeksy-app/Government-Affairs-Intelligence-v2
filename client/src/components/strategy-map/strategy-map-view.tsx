import { SourceBrief } from "./source-brief";
import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { MapReporters, openMedia } from "@/components/reporters-panel";
import { Panel } from "@/components/workspace";
import { useFirmSetup } from "@/hooks/use-firm-setup";
import { cn } from "@/lib/utils";
import { HOUSE_FINDER, SENATE_FINDER, readsAsCasework, stateFromText } from "@shared/casework";
import { INTENT_LABELS, OBJECTIVE_MAX, OBJECTIVE_MIN, routeEvidence, screenObjective, type MapIntent, type MapRoute, type StrategyMap } from "@shared/strategy-map";
import { CaseClarify, CasePlaceBar } from "./casework-panel";
import { EvidenceRail } from "./evidence-rail";
import { OWN, useStrategyMap } from "./map-store";
import { OfficeContacts } from "./office-contacts";
import { MapKey, ROUTE_TONE, RouteBadge, RouteDiagram, type RouteId, type Selection } from "./route-diagram";
import { SaveRouteDialog } from "./save-route-dialog";
import { GoalCards, StartPanel } from "./start-panel";

const EXAMPLES: { who: string; text: string }[] = [
  { who: "Military public affairs", text: "Share our published press release about base housing repairs with interested congressional offices." },
  { who: "Congressional staff", text: "Prepare a research memo for my boss about veterans' disability claims." },
  { who: "Government affairs team", text: "Request an introductory meeting with a congressional office about veterans' services." },
];

/** The Map's shared parts: the objective sits in the page header, the results below it. */
export function useMapView(key: string) {
  const store = useStrategyMap(key);
  const { state, set, mapObjective, findOffices } = store;
  const { data: setup } = useFirmSetup();
  const [blocked, setBlocked] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const results = useRef<HTMLHeadingElement>(null);
  const workspace = setup?.firmName ?? "Our own office";

  // On a phone the answer starts below the header, so bring it into view too.
  const focusResults = () =>
    requestAnimationFrame(() => {
      const el = results.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (el.getBoundingClientRect().top > window.innerHeight * 0.65) el.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  // Move to an answer once, when it arrives, and not when the page is reopened.
  const seen = useRef(state.arrived);
  useEffect(() => {
    if (seen.current === state.arrived) return;
    seen.current = state.arrived;
    focusResults();
  }, [state.arrived]);

  const run = (text: string, intent?: MapIntent) => {
    // One at a time, so a slower, older answer can't replace a newer one.
    if (state.pending) return;
    const goal = text.trim();
    // Checked here first, so text that shouldn't leave this computer doesn't.
    const reason = screenObjective(goal);
    setBlocked(reason);
    if (reason || goal.length < OBJECTIVE_MIN) return set({ problem: null });
    // One person's case comes before any lookup, and its words are never sent.
    if (readsAsCasework(goal)) {
      const place = stateFromText(goal);
      set({ caseText: goal, map: null, offices: null, place, problem: null });
      if (place) findOffices(place, null, workspace);
      else focusResults();
      return;
    }
    mapObjective(goal, intent);
  };

  const useText = (text: string) => {
    set({ objective: text, intent: null, problem: null });
    setBlocked(null);
    input.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    input.current?.focus({ preventScroll: true });
  };

  return { ...store, setup, workspace, blocked, setBlocked, input, results, run, useText };
}
type View = ReturnType<typeof useMapView>;

export function ObjectiveForm({ view }: { view: View }) {
  const { state, set, setup, blocked, setBlocked, input, run, useText, clear } = view;
  const { objective, scope, pending } = state;
  const clients = setup?.clients ?? [];
  const started = !!(objective || state.map || state.caseText || state.problem) && !pending;
  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(objective);
      }}
      data-testid="form-objective"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <div className="flex items-center gap-3">
          <label htmlFor="strategy-objective" className="text-[12px] font-bold uppercase tracking-[0.5px] text-white">
            Your objective
          </label>
          {started && (
            <button
              type="button"
              className="rounded px-1.5 py-1 text-[13px] font-semibold text-[#9fcdea] hover:underline"
              onClick={() => {
                clear();
                setBlocked(null);
                input.current?.focus();
              }}
              data-testid="button-start-over"
            >
              Start over
            </button>
          )}
        </div>
        <div className="flex min-w-0 items-center gap-2 text-[13px] text-[#cbd8e6]" data-testid="map-workspace">
          <span className="shrink-0">Working for</span>
          {clients.length > 0 ? (
            <Select value={scope} onValueChange={(v) => set({ scope: v })} disabled={!!pending}>
              <SelectTrigger className="h-8 min-w-0 max-w-[280px] border-white/35 bg-white/10 text-[13px] font-semibold text-white" aria-label="Working for" data-testid="select-map-workspace">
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
            <span className="truncate font-semibold text-white">{setup?.firmName ?? "Our own office"}</span>
          )}
        </div>
      </div>
      <div className="flex items-stretch gap-2 rounded-lg border border-transparent bg-white p-2 dark:border-white/35 dark:bg-card max-[760px]:flex-col">
        <textarea
          id="strategy-objective"
          ref={input}
          rows={1}
          value={objective}
          maxLength={OBJECTIVE_MAX}
          onChange={(e) => {
            // New words, so the kind of goal picked for the old ones no longer applies.
            set({ objective: e.target.value, intent: null });
            setBlocked(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              run(objective);
            }
          }}
          placeholder="Say what you want to happen, in one sentence."
          aria-describedby={blocked ? "objective-help objective-error" : "objective-help"}
          aria-invalid={!!blocked || undefined}
          className="min-h-[48px] w-full [field-sizing:content] flex-1 resize-y rounded-md border-0 bg-transparent px-3 py-[11px] text-[17px] leading-[26px] text-foreground placeholder:text-muted-foreground max-[760px]:min-h-[84px]"
          data-testid="input-objective"
        />
        <Button type="submit" className="h-[48px] shrink-0 px-6 text-[14px] max-[760px]:w-full" disabled={!!pending || objective.trim().length < OBJECTIVE_MIN} data-testid="button-map-options">
          {pending && <Loader2 className="animate-spin" />}
          {pending ? "Checking…" : "Map my options"}
        </Button>
      </div>
      {blocked && (
        <p id="objective-error" className="mt-2 rounded-md bg-[#fdeceb] px-3 py-2 text-[13.5px] font-semibold text-[#8c2320]" role="alert" data-testid="text-objective-error">
          {blocked}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#cbd8e6]">
        <p id="objective-help">Public information only. Leave out classified, CUI or operational details, claim numbers and medical details.</p>
        <span className="flex flex-wrap items-center gap-x-1 gap-y-1" role="group" aria-label="Example objectives">
          <span>Examples:</span>
          {EXAMPLES.map((e) => (
            <button key={e.who} type="button" onClick={() => useText(e.text)} className="rounded px-1.5 py-1 font-semibold text-white underline decoration-white/40 underline-offset-2 hover:decoration-white" data-testid={`example-${e.who.toLowerCase().replace(/\s+/g, "-")}`}>
              {e.who}
            </button>
          ))}
        </span>
      </div>
    </form>
  );
}

/** What's being checked, and an honest word if it is slow. */
function Waiting({ what, since, onStop }: { what: "map" | "offices"; since: number; onStop: () => void }) {
  const [slow, setSlow] = useState(() => Date.now() - since > 8_000);
  useEffect(() => {
    if (slow) return;
    const timer = setTimeout(() => setSlow(true), Math.max(0, 8_000 - (Date.now() - since)));
    return () => clearTimeout(timer);
  }, [since, slow]);
  return (
    <Panel className="p-5" testId="map-loading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] font-semibold" role="status">
          {what === "offices" ? "Finding the current offices on Congress.gov…" : "Checking Congress.gov, GovInfo, committee calendars, agency releases and your contacts…"}
          {slow && <span className="block text-[13px] font-normal text-muted-foreground" data-testid="text-slow">Still working. Official sources can take up to 40 seconds. You can leave this page and come back.</span>}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onStop} data-testid="button-stop-map">Stop</Button>
      </div>
      <div className="grid gap-4 min-[900px]:grid-cols-3" aria-hidden>
        <Skeleton className="h-[128px] w-full" />
        <Skeleton className="h-[128px] w-full" />
        <Skeleton className="h-[128px] w-full" />
      </div>
    </Panel>
  );
}

function RouteCards({ map, active, onSelect }: { map: StrategyMap; active: RouteId | null; onSelect: (s: Selection) => void }) {
  const first = map.routes.find((r) => routeEvidence(r).length > 0)?.id;
  const evidence = (r: MapRoute) => {
    const count = routeEvidence(r).length;
    if (count) return `${count} ${count === 1 ? "record" : "records"} to check`;
    return r.nodes.some((n) => n.status === "unavailable") ? "Source unavailable" : r.nodes.some((n) => n.status === "reference") ? "Official page to use" : "None found";
  };
  return (
    <ul className={cn("mb-4 grid gap-4", map.routes.length === 3 ? "min-[900px]:grid-cols-3" : "min-[900px]:grid-cols-2")} data-testid="panel-compare-routes">
      {map.routes.map((r) => {
        const open = r.nodes.filter((n) => n.status !== "found");
        return (
          <li
            key={r.id}
            className={cn("relative flex flex-col rounded-lg border border-t-[5px] bg-card px-[18px] pb-4 pt-3.5 text-[13px] transition-shadow hover:shadow-md", ROUTE_TONE[r.id].top, active === r.id && cn("shadow-md ring-2", ROUTE_TONE[r.id].ring))}
            data-testid={`compare-${r.id}`}
          >
            <div className="flex items-center gap-2.5">
              <RouteBadge id={r.id} />
              <button
                type="button"
                onClick={() => onSelect({ kind: "route", route: r.id, nodeId: null })}
                aria-pressed={active === r.id}
                className="min-w-0 text-left text-[16px] font-bold leading-5 tracking-[-0.2px] after:absolute after:inset-0 after:rounded-lg"
              >
                <span className="sr-only">Route {r.id}: </span>
                {r.name}
              </button>
            </div>
            <p className={cn("mt-2.5 text-[14px] font-bold", ROUTE_TONE[r.id].text)}>
              {evidence(r)}
              {r.id === first && <span className="ml-2 rounded bg-[#14253D] px-1.5 py-0.5 text-[11px] font-semibold text-white dark:bg-white/20" data-testid="badge-start-here">Start here</span>}
            </p>
            <p className="mt-1.5 leading-[19px]">{r.nextAction}</p>
            <p className="mt-auto pt-2.5 text-[12.5px] text-muted-foreground">
              Still open: {open.length ? open.map((n) => n.title).join(", ") : "confirm each record"}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export function MapResults({ view, boards, onOpenBoard }: { view: View; boards: { id: string; name: string }[]; onOpenBoard: (id: string) => void }) {
  const { state, set, setup, workspace, results, input, run, useText, findOffices, stop } = view;
  const { objective, scope, map, selected, caseText, place, offices, intent, pending, problem } = state;
  const [saving, setSaving] = useState<{ map: StrategyMap; routeId: RouteId } | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const casework = map?.intent === "casework";

  const select = (next: Selection) => {
    set({ selected: next });
    // On narrower screens the evidence sits below the map: take the reader to it.
    requestAnimationFrame(() => {
      const el = rail.current;
      if (el && el.getBoundingClientRect().top > window.innerHeight - 160) el.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  };
  const retry = () => (caseText ? place && findOffices(place, state.memberId, workspace) : run(objective, intent ?? undefined));

  const outdated = !!map && !pending && (objective.trim() !== map.objective || (!casework && (scope === OWN ? null : scope) !== map.workspace.firmClientId));
  const savingRoute = saving?.map.routes.find((r) => r.id === saving.routeId);

  const failure = problem && !pending && (
    <Panel className="mb-5 border-l-[5px] border-l-[#A53B39] px-6 py-5" testId="panel-map-problem">
      <h2 ref={results} tabIndex={-1} className="ga-serif scroll-mt-10 text-[21px] font-semibold !outline-none">
        {caseText ? "We couldn't load the offices" : problem.again ? "We couldn't finish your map" : "This one wasn't mapped"}
      </h2>
      <p className="mt-1 text-[14px]" role="alert" data-testid="text-map-problem">
        {problem.text} Your objective is still here, and nothing was saved.
      </p>
      {caseText && (
        <p className="mt-1.5 text-[14px]">
          The official pages work now:{" "}
          <a className="font-semibold text-primary hover:underline" href={HOUSE_FINDER.url} target="_blank" rel="noopener noreferrer">find a House member</a> or{" "}
          <a className="font-semibold text-primary hover:underline" href={SENATE_FINDER.url} target="_blank" rel="noopener noreferrer">contact a senator</a>.
        </p>
      )}
      {problem.again && (
        <Button type="button" className="mt-3.5 text-[13px]" onClick={retry} data-testid="button-try-again">
          <RotateCcw /> Try again
        </Button>
      )}
    </Panel>
  );

  // Answers to an older question are put away, not shown beside the new one.
  const showOld = () => {
    if (!map) return;
    set({ objective: map.objective, intent: map.intent === "casework" ? null : map.intent, ...(casework ? {} : { scope: map.workspace.firmClientId ?? OWN }), problem: null });
    view.setBlocked(null);
  };
  const stale = map && (
    <Panel className="border-l-[5px] border-l-[#1c5fa8] px-6 py-5" testId="map-outdated">
      {!problem && (
        <>
          <h2 ref={results} tabIndex={-1} className="ga-serif scroll-mt-10 text-[21px] font-semibold !outline-none">
            {objective.trim() !== map.objective ? "Your objective changed" : "You changed who this is for"}, so the old results are hidden
          </h2>
          <p className="mt-1 text-[14px]" role="status">Map it again to see results for what you've entered now.</p>
        </>
      )}
      <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-2.5", !problem && "mt-3.5")}>
        {!problem && (
          <Button type="button" className="h-11 px-5 text-[14px] max-[760px]:w-full" onClick={() => run(objective, intent ?? undefined)} disabled={objective.trim().length < OBJECTIVE_MIN} data-testid="button-remap">
            <RotateCcw /> {objective.trim() !== map.objective ? "Map my new objective" : "Map again"}
          </Button>
        )}
        <button type="button" className="min-h-[36px] rounded text-left text-[13.5px] font-semibold text-primary hover:underline" onClick={showOld} data-testid="button-show-old">
          Go back to “{map.objective.length > 90 ? `${map.objective.slice(0, 90).trimEnd()}…` : map.objective}”
        </button>
      </div>
    </Panel>
  );

  let body;
  if (pending) body = <Waiting what={pending.what} since={pending.since} onStop={stop} />;
  else if (caseText && !map) body = <CaseClarify text={caseText} place={place} busy={false} headingRef={problem ? null : results} onPlace={(s) => findOffices(s, null, workspace)} onEdit={() => { input.current?.focus(); input.current?.select(); }} />;
  else if (map && outdated) body = stale;
  else if (map) {
    body = (
      <>
        {casework && offices && (
          <CasePlaceBar offices={offices} busy={!!pending} onPlace={(s) => findOffices(s, null, workspace)} onMember={(id) => findOffices(offices.state, id, workspace)} />
        )}
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <h2 ref={problem ? null : results} tabIndex={-1} className="ga-serif scroll-mt-10 text-[23px] font-semibold tracking-[-0.3px] !outline-none">
            {casework ? "Where to ask for help" : "Recommended routes"}
          </h2>
          <span className={cn("rounded px-2 py-1 text-[11px] font-bold uppercase tracking-[0.3px]", casework ? "bg-[#d9ebe8] text-[#0a4f48] dark:bg-teal-400/15 dark:text-teal-200" : "bg-[#f6e3c8] text-[#6f4312] dark:bg-amber-400/15 dark:text-amber-200")} data-testid="badge-map-status">
            {casework ? "Official offices" : "Possible, not confirmed"}
          </span>
        </div>
        <div className="mb-4 space-y-1.5 text-[13.5px] text-muted-foreground" data-testid="map-reading">
          {casework ? (
            <p>
              We read this as help with one person's case, so we skipped the search for introductions. What you typed stayed on this page. <strong className="font-semibold text-foreground">Nothing about the case was sent or saved.</strong>
            </p>
          ) : (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>We read this as:</span>
              <Select value={map.intent} onValueChange={(v) => run(map.objective, v as MapIntent)}>
                <SelectTrigger className="h-8 w-auto gap-1.5 bg-card text-[13px] font-semibold text-foreground" aria-label="Kind of goal" data-testid="select-map-intent">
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
          )}
          {map.limits.map((l) => (
            <p key={l} className="font-medium text-foreground" data-testid="map-limit">{l}</p>
          ))}
        </div>
        {!problem && <SourceBrief map={map} />}
        {map.contacts && <OfficeContacts list={map.contacts} />}
        <RouteCards map={map} active={selected.kind === "route" ? selected.route : null} onSelect={select} />
        <div className="grid items-start gap-4 min-[1440px]:grid-cols-[minmax(0,1fr)_minmax(350px,410px)] min-[1440px]:grid-rows-[auto_1fr]">
          <div className="min-w-0">
            <Panel testId="panel-route-map">
              <RouteDiagram map={map} example={false} selected={selected} onSelect={select} />
            </Panel>
            <MapKey />
            <p className="mt-3 max-w-[90ch] text-[12.5px] text-muted-foreground" data-testid="map-footnote">
              Checked {new Date(map.checkedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" })} ET.{" "}
              {casework ? "Names from Congress.gov. Confirm the office before you share anything personal." : "Official records, your own contacts and the public stories you already collect. Nothing here confirms a relationship, a meeting or who will attend."}
            </p>
          </div>
          <div ref={rail} className="min-w-0 scroll-mt-20 min-[1440px]:col-start-2 min-[1440px]:row-span-2 min-[1440px]:row-start-1">
            <Panel testId="panel-evidence">
              <EvidenceRail map={map} example={false} selected={selected} onSave={(routeId) => !casework && setSaving({ map, routeId })} />
            </Panel>
            {map.intent === "media" && (
              <Button type="button" variant="outline" className="mt-4 w-full text-[13px]" onClick={() => openMedia(map.mediaTopic ?? map.topic)} data-testid="button-open-media">
                Open this in the Media Directory
              </Button>
            )}
          </div>
          {!casework && map.reporters && (
            <Panel testId="panel-reporters" className="min-[1440px]:col-start-1 min-[1440px]:row-start-2">
              <MapReporters map={map} />
            </Panel>
          )}
        </div>
        <h2 className="mb-3 mt-8 text-[18px] font-bold tracking-[-0.2px]">Start something else</h2>
        <GoalCards setup={setup} onUse={useText} />
      </>
    );
  } else body = <StartPanel setup={setup} onUse={useText} boards={boards} onOpenBoard={onOpenBoard} />;

  return (
    <>
      {failure}
      {body}
      {saving && savingRoute && <SaveRouteDialog map={saving.map} route={savingRoute} onClose={() => setSaving(null)} />}
    </>
  );
}
