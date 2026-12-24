import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CircleDashed, CircleOff, ExternalLink, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MapNode, MapRoute, StrategyMap } from "@shared/strategy-map";

export type RouteId = MapRoute["id"];
/** What the evidence panel shows: a whole route, one step of it, or either end. */
export type Selection = { kind: "route"; route: RouteId; nodeId: string | null } | { kind: "start" } | { kind: "goal" };

// Three colors that stay apart for color-blind readers, always with a letter
// and, on the map, a line style of their own.
export const ROUTE_TONE: Record<RouteId, { text: string; line: string; ring: string; solid: string; left: string; top: string; soft: string; dash?: string }> = {
  A: { text: "text-[#0a5f56] dark:text-teal-300", line: "text-[#0b6b61] dark:text-teal-400", ring: "ring-[#0b6b61] dark:ring-teal-400", solid: "bg-[#0b6b61]", left: "border-l-[#0b6b61] dark:border-l-teal-400", top: "border-t-[#0b6b61] dark:border-t-teal-400", soft: "bg-[#e2f0ee] dark:bg-teal-400/10" },
  B: { text: "text-[#1a5695] dark:text-sky-300", line: "text-[#1c5fa8] dark:text-sky-400", ring: "ring-[#1c5fa8] dark:ring-sky-400", solid: "bg-[#1c5fa8]", left: "border-l-[#1c5fa8] dark:border-l-sky-400", top: "border-t-[#1c5fa8] dark:border-t-sky-400", soft: "bg-[#e4edf8] dark:bg-sky-400/10", dash: "9 5" },
  C: { text: "text-[#93391a] dark:text-orange-300", line: "text-[#a2431d] dark:text-orange-400", ring: "ring-[#a2431d] dark:ring-orange-400", solid: "bg-[#a2431d]", left: "border-l-[#a2431d] dark:border-l-orange-400", top: "border-t-[#a2431d] dark:border-t-orange-400", soft: "bg-[#f9e9e2] dark:bg-orange-400/10", dash: "2 5" },
};

export const RouteBadge = ({ id, small }: { id: RouteId; small?: boolean }) => (
  <span className={cn("grid shrink-0 place-items-center rounded-full font-bold text-white", small ? "h-[18px] w-[18px] text-[11px]" : "h-7 w-7 text-[14px]", ROUTE_TONE[id].solid)} aria-hidden>
    {id}
  </span>
);

const STATUS_ICON = { found: CheckCircle2, reference: ExternalLink, missing: CircleDashed, unavailable: TriangleAlert, off: CircleOff } as const;

/** What the marks on the steps mean. */
export const MapKey = () => (
  <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-muted-foreground" aria-label="What the marks mean" data-testid="map-key">
    {([["found", "A record is linked"], ["reference", "An official page to check yourself"], ["missing", "Looked, nothing found"], ["unavailable", "Source didn't answer"], ["off", "Not checked"]] as const).map(([k, text]) => {
      const Icon = STATUS_ICON[k];
      return (
        <li key={k} className="flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {text}
        </li>
      );
    })}
  </ul>
);

/** Below this the diagram would squeeze its text, so the routes stack instead. */
const STACK_BELOW = 740;
const NODE_H = 78;
const ROW_TOP = [76, 190, 304];
const CANVAS_H = 410;
const END_H = 120;
const END_TOP = ROW_TOP[1] + NODE_H / 2 - END_H / 2;

/** Column positions for the space available, so text never has to shrink to fit. */
function columns(width: number) {
  const w = Math.max(width, STACK_BELOW);
  const spare = w - STACK_BELOW;
  const share = (of: number) => Math.round(spare * of);
  const pad = 18 + Math.min(share(0.02), 8);
  const start = 128 + Math.min(share(0.16), 52);
  const goal = 152 + Math.min(share(0.2), 66);
  const gap = 24 + Math.min(share(0.03), 10);
  const lead = 48 + Math.min(share(0.06), 20);
  const exit = 48 + Math.min(share(0.1), 70);
  const step = Math.min(Math.floor((w - pad * 2 - start - goal - gap - lead - exit) / 2), 230);
  const c1 = pad + start + lead;
  const c2 = c1 + step + gap;
  return { w, pad, start, goal, step, c1, c2, goalX: w - pad - goal };
}

const EYEBROW = "text-[11px] font-bold uppercase tracking-[0.4px]";
const NODE = "absolute rounded-lg border bg-card px-2.5 py-2 text-left shadow-sm transition-shadow hover:shadow-md";

export function RouteDiagram({
  map,
  example,
  selected,
  onSelect,
}: {
  map: StrategyMap;
  example: boolean;
  selected: Selection;
  onSelect: (s: Selection) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const stacked = width !== null && width < STACK_BELOW;
  const activeRoute = selected.kind === "route" ? selected.route : null;
  const isNode = (id: string) => (selected.kind === "route" ? selected.nodeId === id : selected.kind === id);
  const evidence = (n: MapNode) =>
    example ? "" : { found: `${n.records.length} found`, reference: "Check here", missing: "Nothing found", unavailable: "Unavailable", off: "Switched off" }[n.status];
  // "Checked" ends (start, goal) speak for themselves; steps say what was found.
  const describe = (n: MapNode, where: string) => [where, n.title, n.subtitle, evidence(n)].filter(Boolean).join(". ");

  const setStep = (by: number) => setZoom((z) => Math.min(1.5, Math.max(0.7, Math.round((z + by) * 10) / 10)));
  const fit = () => {
    setZoom(1);
    box.current?.scrollTo({ left: 0, top: 0 });
  };

  const end = (which: "start" | "goal", style?: React.CSSProperties) => {
    const n = map[which];
    return (
      <button
        type="button"
        onClick={() => onSelect({ kind: which })}
        aria-pressed={isNode(which)}
        aria-label={describe(n, which === "start" ? "Start" : "Destination")}
        className={cn(
          style ? NODE : "w-full rounded-lg border bg-card px-3 py-2.5 text-left",
          "border-[#14253D] !bg-[#14253D] text-white dark:border-white/30 dark:!bg-[#22395a]",
          isNode(which) && "ring-[3px] ring-[#6fb3de] ring-offset-2 ring-offset-card",
        )}
        style={style}
        data-testid={`map-node-${which}`}
      >
        <span className={cn(EYEBROW, "mb-1 block text-[#9fcdea]")}>
          {which === "start" ? "Start" : "Goal"}
        </span>
        <span className="line-clamp-2 break-words text-[14px] font-bold leading-[18px]">{n.title}</span>
        <span className="line-clamp-2 text-[12px] leading-4 text-[#d5e0eb]">{n.subtitle}</span>
      </button>
    );
  };

  const step = (route: MapRoute, n: MapNode, style?: React.CSSProperties) => {
    const Icon = STATUS_ICON[n.status];
    return (
    <button
      key={n.id}
      type="button"
      onClick={() => onSelect({ kind: "route", route: route.id, nodeId: n.id })}
      aria-pressed={isNode(n.id)}
      aria-label={describe(n, `Route ${route.id}, ${route.name}`)}
      className={cn(
        style ? NODE : "w-full rounded-lg border bg-card px-3 py-2.5 text-left",
        "border-l-4",
        ROUTE_TONE[route.id].left,
        isNode(n.id) && cn("ring-2", ROUTE_TONE[route.id].ring, ROUTE_TONE[route.id].soft),
      )}
      style={style}
      data-testid={`map-node-${n.id}`}
    >
      <span className="line-clamp-1 text-[14px] font-bold leading-[18px]">{n.title}</span>
      <span className="mt-0.5 line-clamp-1 text-[12px] leading-4 text-muted-foreground">{n.subtitle}</span>
      {!example && (
        <span className={cn("mt-0.5 flex items-center gap-1 text-[12px] font-semibold leading-4", n.status === "found" ? ROUTE_TONE[route.id].text : "text-muted-foreground")}>
          <Icon className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{evidence(n)}</span>
        </span>
      )}
    </button>
    );
  };

  const routeLabel = (route: MapRoute) => (
    <button
      type="button"
      onClick={() => onSelect({ kind: "route", route: route.id, nodeId: null })}
      aria-pressed={activeRoute === route.id && selected.kind === "route" && !selected.nodeId}
      className={cn("flex max-w-full items-center gap-1 rounded text-left text-[12px] font-bold tracking-[-0.1px] hover:underline", ROUTE_TONE[route.id].text)}
      data-testid={`map-route-${route.id}`}
    >
      <span className="sr-only">Route {route.id}: </span>
      <RouteBadge id={route.id} small />
      <span className="truncate">{route.name}</span>
    </button>
  );

  const c = columns((width ?? 940) - 2);
  const mid = (row: number) => ROW_TOP[row] + NODE_H / 2;
  const center = END_TOP + END_H / 2;
  const trunk = c.pad + c.start + 16;
  const gather = c.goalX - 20;
  const rowOf = (i: number) => (map.routes.length === 2 ? i * 2 : i);

  return (
    <>
      <div className="flex min-h-[53px] items-center justify-between gap-3 border-b px-[17px] py-2.5">
        <h3 className="text-[16px] font-bold tracking-[-0.2px]">{example ? "How the routes compare" : "Route map"}</h3>
        {!stacked && (
          <div className="flex items-center gap-1 text-[12px] font-semibold text-muted-foreground" role="group" aria-label="Zoom">
            <button type="button" className="rounded px-2 py-1 hover:text-foreground" onClick={fit} data-testid="button-map-fit">
              Fit to view
            </button>
            <button type="button" className="h-7 w-7 rounded text-[15px] hover:bg-muted hover:text-foreground disabled:opacity-40" onClick={() => setStep(-0.1)} disabled={zoom <= 0.7} aria-label="Zoom out" data-testid="button-map-zoom-out">
              −
            </button>
            <span className="w-10 text-center tabular-nums" aria-live="polite" data-testid="text-map-zoom">
              {Math.round(zoom * 100)}%
            </span>
            <button type="button" className="h-7 w-7 rounded text-[15px] hover:bg-muted hover:text-foreground disabled:opacity-40" onClick={() => setStep(0.1)} disabled={zoom >= 1.5} aria-label="Zoom in" data-testid="button-map-zoom-in">
              +
            </button>
          </div>
        )}
      </div>

      <div
        ref={box}
        className="overflow-auto bg-[#fdfcf9] bg-[radial-gradient(circle,#ded7ca_1px,transparent_1px)] [background-size:21px_21px] dark:bg-transparent dark:bg-[radial-gradient(circle,rgba(255,255,255,0.12)_1px,transparent_1px)]"
        data-testid="map-canvas"
        data-layout={stacked ? "stacked" : "diagram"}
      >
        {stacked ? (
          <ol className="space-y-3 p-3">
            <li>{end("start")}</li>
            {map.routes.map((route) => (
              <li key={route.id} className="rounded-lg border bg-card/80 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  {routeLabel(route)}
                  <span className={cn(EYEBROW, ROUTE_TONE[route.id].text)}>{route.linkLabel}</span>
                </div>
                {step(route, route.nodes[0])}
                <span className={cn("block py-0.5 text-center text-[14px] leading-4", ROUTE_TONE[route.id].line)} aria-hidden>
                  ↓
                </span>
                {step(route, route.nodes[1])}
              </li>
            ))}
            <li>{end("goal")}</li>
          </ol>
        ) : (
          <div style={{ width: c.w * zoom, height: CANVAS_H * zoom }}>
            <div className="relative origin-top-left" style={{ width: c.w, height: CANVAS_H, transform: `scale(${zoom})` }}>
              <p className={cn(EYEBROW, "absolute top-4 text-muted-foreground")} style={{ left: c.pad }}>Start</p>
              <p className={cn(EYEBROW, "absolute top-4 text-muted-foreground")} style={{ left: c.c1 }}>Possible paths</p>
              <p className={cn(EYEBROW, "absolute top-4 text-muted-foreground")} style={{ left: c.goalX }}>Destination</p>

              <svg className="pointer-events-none absolute inset-0" width={c.w} height={CANVAS_H} aria-hidden>
                <defs>
                  {map.routes.map((r) => (
                    <marker key={r.id} id={`map-arrow-${r.id}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                      <path d="M0 0 L8 4 L0 8 Z" fill="currentColor" className={ROUTE_TONE[r.id].line} />
                    </marker>
                  ))}
                </defs>
                {/* The chosen route is drawn last, on top of the shared stretches. */}
                {map.routes
                  .map((r, i) => ({ r, y: mid(rowOf(i)) }))
                  .sort((a, b) => Number(a.r.id === activeRoute) - Number(b.r.id === activeRoute))
                  .map(({ r, y }) => (
                    <g key={r.id} className={ROUTE_TONE[r.id].line} fill="none" stroke="currentColor" strokeWidth={r.id === activeRoute ? 3.25 : 1.75} strokeDasharray={ROUTE_TONE[r.id].dash} strokeLinecap="round" strokeLinejoin="round">
                      <path d={`M${c.pad + c.start} ${center} H${trunk} V${y} H${c.c1 - 2}`} markerEnd={`url(#map-arrow-${r.id})`} />
                      <path d={`M${c.c1 + c.step} ${y} H${c.c2 - 2}`} markerEnd={`url(#map-arrow-${r.id})`} />
                      <path d={`M${c.c2 + c.step} ${y} H${gather} V${center} H${c.goalX - 2}`} markerEnd={`url(#map-arrow-${r.id})`} />
                    </g>
                  ))}
              </svg>

              {end("start", { left: c.pad, top: END_TOP, width: c.start, height: END_H })}
              {map.routes.map((route, i) => {
                const top = ROW_TOP[rowOf(i)];
                return (
                  <div key={route.id}>
                    <div className="absolute flex" style={{ left: c.c1, top: top - 24, width: c.step }}>
                      {routeLabel(route)}
                    </div>
                    <p className={cn(EYEBROW, "absolute truncate", ROUTE_TONE[route.id].text)} style={{ left: c.c2, top: top - 21, width: c.step }}>
                      {route.linkLabel}
                    </p>
                    {step(route, route.nodes[0], { left: c.c1, top, width: c.step, height: NODE_H })}
                    {step(route, route.nodes[1], { left: c.c2, top, width: c.step, height: NODE_H })}
                  </div>
                );
              })}
              {end("goal", { left: c.goalX, top: END_TOP, width: c.goal, height: END_H })}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
