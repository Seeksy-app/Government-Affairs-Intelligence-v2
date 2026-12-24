import { useState } from "react";
import { ArrowRight, CalendarClock, FileSearch, Handshake, LifeBuoy, Mic, NotebookPen, type LucideIcon } from "lucide-react";
import { Panel } from "@/components/workspace";
import type { FirmSetup } from "@/hooks/use-firm-setup";
import { cn } from "@/lib/utils";
import { EvidenceRail } from "./evidence-rail";
import { EXAMPLE_MAP } from "./example-map";
import { RouteDiagram, type Selection } from "./route-diagram";

type Goal = { id: string; icon: LucideIcon; title: string; why: string; text: (about: string) => string };

const GOALS: Goal[] = [
  { id: "get-an-introduction", icon: Handshake, title: "Get an introduction", why: "Offices with a public record on the issue, and your own contacts who could help.", text: (t) => `Request an introductory meeting with a congressional office about ${t}.` },
  { id: "track-an-event", icon: CalendarClock, title: "Track an event", why: "What is officially scheduled, and when.", text: (t) => `What hearings are officially scheduled about ${t}, and when?` },
  { id: "find-information", icon: FileSearch, title: "Find information", why: "Where a bill stands and what comes next.", text: (t) => `What is the next legislative milestone for ${t}?` },
  { id: "prepare-a-meeting", icon: NotebookPen, title: "Prepare a meeting", why: "The records worth bringing with you.", text: (t) => `Prepare for a meeting about ${t}: what information should we bring?` },
  { id: "find-reporters", icon: Mic, title: "Find reporters", why: "Who has covered the issue, with dated stories.", text: (t) => `Which reporters cover ${t}?` },
];
export const CASE_EXAMPLE = "Help a constituent with a veterans' disability claim.";
const FALLBACK = "veterans' disability claims";

/** The firm's own topics, from its practice settings. None are looked up until someone maps one. */
const topicsOf = (setup?: FirmSetup) =>
  // Broad policy areas only stand in when no specific topics are set.
  (setup?.profile?.watchlistTopics?.length ? setup.profile.watchlistTopics : (setup?.profile?.industries ?? []).map((i) => `${i} policy`))
    .map((t) => t.trim())
    .filter((t, i, all) => t.length > 2 && t.length <= 80 && all.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i);

export function GoalCards({ setup, onUse, lead }: { setup?: FirmSetup; onUse: (text: string) => void; lead?: boolean }) {
  const topics = topicsOf(setup);
  const about = (i: number) => (topics.length ? topics[i % topics.length] : FALLBACK);
  const card = "group flex h-full flex-col rounded-lg border bg-card p-[18px] text-left transition-[border-color,box-shadow] hover:border-[#1c5fa8] hover:shadow-md dark:hover:border-sky-400";
  return (
    <div className={cn("grid gap-4 min-[760px]:grid-cols-2", !lead && "min-[1200px]:grid-cols-3")}>
      {GOALS.map((g, i) => {
        const first = lead && i === 0;
        const Icon = g.icon;
        return (
          <button
            key={g.id}
            type="button"
            onClick={() => onUse(g.text(about(i)))}
            className={cn(card, first && "border-l-[5px] border-l-[#1c5fa8] min-[760px]:col-span-2 dark:border-l-sky-400")}
            data-testid={`goal-${g.id}`}
          >
            <span className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[#14253D] text-white dark:bg-white/15">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className={cn("font-bold", first ? "text-[18px] tracking-[-0.2px]" : "text-[15px]")}>{g.title}</span>
            </span>
            <span className="mt-2 block text-[13px] text-muted-foreground">{g.why}</span>
            {lead && <span className={cn("mt-3 block font-medium", first ? "ga-serif text-[19px] leading-[27px]" : "text-[13.5px] leading-5")}>“{g.text(about(i))}”</span>}
            {lead && (
              <span className="mt-auto flex items-center gap-1 pt-3 text-[13px] font-semibold text-primary group-hover:underline">
                Use this objective <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </span>
            )}
          </button>
        );
      })}
      <button type="button" onClick={() => onUse(CASE_EXAMPLE)} className={cn(card, lead && "min-[760px]:col-span-2")} data-testid="goal-help-with-a-case">
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[#a2431d] text-white dark:bg-orange-400/25">
            <LifeBuoy className="h-4 w-4" aria-hidden />
          </span>
          <span className="text-[15px] font-bold">Help one person</span>
        </span>
        <span className="mt-2 block text-[13px] text-muted-foreground">A claim, passport or refund stuck at a federal agency goes to that person's own offices.</span>
        {lead && <span className="mt-3 block text-[13.5px] font-medium leading-5">“{CASE_EXAMPLE}”</span>}
        {lead && (
          <span className="mt-auto flex items-center gap-1 pt-3 text-[13px] font-semibold text-primary group-hover:underline">
            Use this objective <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        )}
      </button>
    </div>
  );
}

/** Before anything is mapped: where to begin, not a picture of made-up routes. */
export function StartPanel({
  setup,
  onUse,
  boards,
  onOpenBoard,
}: {
  setup?: FirmSetup;
  onUse: (text: string) => void;
  boards: { id: string; name: string }[];
  onOpenBoard: (id: string) => void;
}) {
  const [showExample, setShowExample] = useState(false);
  const [selected, setSelected] = useState<Selection>({ kind: "route", route: "A", nodeId: null });
  const own = topicsOf(setup).length > 0;
  const example = { ...EXAMPLE_MAP, start: { ...EXAMPLE_MAP.start, title: setup?.firmName ?? EXAMPLE_MAP.start.title } };
  return (
    <div data-testid="map-start">
      <div className="grid items-start gap-6 min-[1200px]:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <section aria-labelledby="start-heading">
          <h2 id="start-heading" className="ga-serif text-[23px] font-semibold tracking-[-0.3px]">
            Recommended starting points
          </h2>
          <p className="mb-4 mt-0.5 text-[13px] text-muted-foreground" data-testid="text-start-basis">
            {own ? `Built from the topics in ${setup?.firmName ?? "your firm"}'s practice settings. Pick one, edit it, then map it.` : "Pick one, make it yours, then map it."}
          </p>
          <GoalCards setup={setup} onUse={onUse} lead />
        </section>

        <aside className="space-y-4 min-[1200px]:pt-[70px]">
          {boards.length > 0 && (
            <Panel testId="panel-saved">
              <h3 className="border-b px-[18px] py-3 text-[15px] font-bold">Pick up where you left off</h3>
              <ul className="divide-y">
                {boards.slice(0, 4).map((b) => (
                  <li key={b.id}>
                    <button type="button" onClick={() => onOpenBoard(b.id)} className="flex w-full items-center justify-between gap-3 px-[18px] py-2.5 text-left text-[13.5px] font-semibold hover:bg-muted" data-testid={`saved-${b.id}`}>
                      <span className="min-w-0 truncate">{b.name}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel className="p-[18px]" testId="panel-how">
            <h3 className="text-[15px] font-bold">What you'll get</h3>
            <ol className="mt-2.5 space-y-2.5 text-[13px]">
              {["Two or three routes to compare, with a suggested place to start.", "The record behind each step, with its source and date.", "What isn't known yet, and one next action."].map((t, i) => (
                <li key={t} className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#14253D] text-[11px] font-bold text-white dark:bg-white/20" aria-hidden>
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="mt-3.5 rounded text-[13px] font-semibold text-primary hover:underline"
              onClick={() => setShowExample((v) => !v)}
              aria-expanded={showExample}
              aria-controls="map-example"
              data-testid="button-show-example"
            >
              {showExample ? "Hide the example map" : "See an example map"}
            </button>
          </Panel>
        </aside>
      </div>

      {showExample && (
        <section id="map-example" className="mt-7" aria-label="Example map">
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-[18px] font-bold tracking-[-0.2px]">Example map</h2>
            <span className="rounded bg-[#f6e3c8] px-2 py-1 text-[11px] font-bold uppercase tracking-[0.3px] text-[#6f4312] dark:bg-amber-400/15 dark:text-amber-200" data-testid="badge-map-status">
              Illustrative only
            </span>
            <p className="text-[13px] text-muted-foreground">Roles, not real people. No actual contacts, dates or relationships are shown.</p>
          </div>
          <div className="grid items-start gap-4 min-[1440px]:grid-cols-[minmax(0,1fr)_minmax(340px,396px)]">
            <Panel testId="panel-route-map">
              <RouteDiagram map={example} example selected={selected} onSelect={setSelected} />
            </Panel>
            <Panel testId="panel-evidence">
              <EvidenceRail map={example} example selected={selected} onSave={() => {}} />
            </Panel>
          </div>
        </section>
      )}
    </div>
  );
}
