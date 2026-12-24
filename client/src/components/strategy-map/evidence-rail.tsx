import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatEvidenceDate, routeEvidence, type CheckStatus, type MapNode, type StrategyMap } from "@shared/strategy-map";
import { ROUTE_TONE, type Selection } from "./route-diagram";

export const STATUS_LABEL: Record<CheckStatus, string> = {
  found: "Found",
  reference: "Not checked: look here",
  missing: "Nothing found",
  unavailable: "Source unavailable",
  off: "Switched off",
};

function Check({ node, example, current }: { node: MapNode; example: boolean; current: boolean }) {
  return (
    <section
      className={cn("-mx-2 rounded-md border-l-[3px] border-transparent px-2 py-1.5", current && "border-primary bg-primary/5")}
      aria-current={current || undefined}
      data-testid={`evidence-${node.id}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 className="text-[13px] font-bold">{node.title}</h4>
        {!example && (
          <span className={cn("text-[12px] font-semibold", node.status === "found" ? "text-[#2b6e4d] dark:text-emerald-300" : "text-muted-foreground")}>
            {STATUS_LABEL[node.status]}
          </span>
        )}
      </div>
      <p className="mt-0.5 text-[12.5px] leading-[18px] text-muted-foreground">{node.summary}</p>
      {node.records.length > 0 && (
        <ul className="mt-2 space-y-2">
          {node.records.map((r, i) => {
            const when = formatEvidenceDate(r.date);
            return (
              <li key={`${r.title}-${i}`} className="border-l-2 border-border pl-2.5 text-[12.5px] leading-[18px]">
                {r.url && /^https?:\/\//.test(r.url) ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                    {r.title}
                    <ExternalLink className="ml-1 inline h-3 w-3" aria-hidden />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="font-semibold">{r.title}</span>
                )}
                {r.detail && <span className="block text-foreground/85">{r.detail}</span>}
                <span className="block text-[12px] text-muted-foreground">
                  {r.source} · {when ? `${r.dateLabel} ${when}` : r.dateLabel === "Not read here" ? r.dateLabel : `${r.dateLabel}: no date given`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function EvidenceRail({
  map,
  example,
  selected,
  onSave,
}: {
  map: StrategyMap;
  example: boolean;
  selected: Selection;
  onSave: (routeId: "A" | "B" | "C") => void;
}) {
  const route = selected.kind === "route" ? (map.routes.find((r) => r.id === selected.route) ?? map.routes[0]) : null;
  const end = selected.kind === "start" ? map.start : selected.kind === "goal" ? map.goal : null;
  const found = route ? routeEvidence(route).length : 0;

  return (
    <>
      <div className="border-b px-[17px] py-[14px]">
        <h3 className="text-[17px] font-bold tracking-[-0.2px]" aria-live="polite" data-testid="text-rail-title">
          {route ? `Route ${route.id} · Evidence` : selected.kind === "start" ? "Start · Details" : "Destination · Details"}
        </h3>
      </div>
      <div className="space-y-2.5 px-[17px] py-[14px]">
        {route && (
          <>
            <p className={cn("inline-block rounded bg-[#e4f1ea] px-2 py-1 text-[11px] font-bold uppercase tracking-[0.3px] text-[#2b6e4d] dark:bg-emerald-400/15 dark:text-emerald-200")}>
              Potential, not confirmed
            </p>
            <p className={cn("text-[13px] font-bold", ROUTE_TONE[route.id].text)}>{route.name}</p>
            <p className="text-[14px] font-bold">What to verify</p>
            {route.nodes.map((n) => (
              <Check key={n.id} node={n} example={example} current={selected.kind === "route" && selected.nodeId === n.id} />
            ))}
            <section data-testid="rail-uncertainty">
              <h4 className="text-[13px] font-bold">What we don't know</h4>
              <p className="mt-0.5 text-[12.5px] leading-[18px] text-muted-foreground">{route.uncertainty}</p>
            </section>
          </>
        )}
        {end && <Check node={end} example={example || selected.kind === "start"} current={false} />}
      </div>
      {route && (
        <div className="border-t px-[17px] py-[14px]">
          <h4 className="text-[14px] font-bold">Next action</h4>
          <p className="mb-3 mt-0.5 text-[13px] leading-[19px] text-muted-foreground" data-testid="rail-next-action">
            {route.nextAction}
          </p>
          <Button className="w-full text-[13px]" disabled={example || found === 0} onClick={() => onSave(route.id)} aria-describedby="save-route-hint" data-testid="button-save-route">
            Save route to pipeline
          </Button>
          <p id="save-route-hint" className="mt-2 text-[12px] text-muted-foreground">
            {example
              ? "This is an example. Map your own objective to save a route."
              : found === 0
                ? route.nodes.some((n) => n.status === "unavailable")
                  ? "A source didn't answer, so there is nothing to save yet. Map it again in a few minutes."
                  : "No evidence was found for this route, so there is nothing to save yet."
                : "You choose the strategy and confirm before anything is saved."}
          </p>
        </div>
      )}
    </>
  );
}
