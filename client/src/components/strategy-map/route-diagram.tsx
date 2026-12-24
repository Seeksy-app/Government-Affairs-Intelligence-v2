import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { MapNode, MapRoute, StrategyMap } from "@shared/strategy-map";

export type RouteId = MapRoute["id"];
/** What the evidence panel shows: a whole route, one step of it, or either end. */
export type Selection = { kind: "route"; route: RouteId; nodeId: string | null } | { kind: "start" } | { kind: "goal" };

export const ROUTE_TONE: Record<RouteId, { text: string; line: string; ring: string }> = {
  A: { text: "text-[#2b6e4d] dark:text-emerald-300", line: "text-[#3a7d5c] dark:text-emerald-400", ring: "border-[#3a7d5c] ring-[#3a7d5c] dark:border-emerald-400 dark:ring-emerald-400" },
  B: { text: "text-[#17669b] dark:text-sky-300", line: "text-[#1a6ca3] dark:text-sky-400", ring: "border-[#1a6ca3] ring-[#1a6ca3] dark:border-sky-400 dark:ring-sky-400" },
  C: { text: "text-[#8a551a] dark:text-amber-300", line: "text-[#9a6428] dark:text-amber-400", ring: "border-[#9a6428] ring-[#9a6428] dark:border-amber-400 dark:ring-amber-400" },
};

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
const NODE = "absolute rounded-lg border bg-card px-2.5 py-2.5 text-left transition-shadow hover:shadow-md";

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
          "border-[#1a6ca3] dark:border-sky-400",
          isNode(which) && "ring-2 ring-[#1a6ca3] dark:ring-sky-400",
        )}
        style={style}
        data-testid={`map-node-${which}`}
      >
        <span className={cn(EYEBROW, "mb-1 inline-block rounded bg-[#e3eff8] px-1.5 py-0.5 text-[#17598a] dark:bg-sky-400/15 dark:text-sky-200")}>
          {which === "start" ? "Start" : "Goal"}
        </span>
        <span className="line-clamp-2 break-words text-[14px] font-bold leading-[18px]">{n.title}</span>
        <span className="line-clamp-2 text-[12px] leading-4 text-muted-foreground">{n.subtitle}</span>
      </button>
    );
  };

  const step = (route: MapRoute, n: MapNode, style?: React.CSSProperties) => (
    <button
      key={n.id}
      type="button"
      onClick={() => onSelect({ kind: "route", route: route.id, nodeId: n.id })}
      aria-pressed={isNode(n.id)}
      aria-label={describe(n, `Route ${route.id}, ${route.name}`)}
      className={cn(
        style ? NODE : "w-full rounded-lg border bg-card px-3 py-2.5 text-left",
        !example && n.status !== "found" && "border-dashed border-[#a9b8c7] dark:border-muted-foreground/50",
        isNode(n.id) && cn("ring-2", ROUTE_TONE[route.id].ring),
      )}
      style={style}
      data-testid={`map-node-${n.id}`}
    >
      <span className="line-clamp-1 text-[14px] font-bold leading-[18px]">{n.title}</span>
      <span className="mt-0.5 line-clamp-1 text-[12px] leading-4 text-muted-foreground">{n.subtitle}</span>
      {!example && (
        <span className={cn("mt-0.5 line-clamp-1 text-[12px] font-semibold leading-4", n.status === "found" ? ROUTE_TONE[route.id].text : "text-muted-foreground")}>
          {evidence(n)}
        </span>
      )}
    </button>
  );

  const routeLabel = (route: MapRoute) => (
    <button
      type="button"
      onClick={() => onSelect({ kind: "route", route: route.id, nodeId: null })}
      aria-pressed={activeRoute === route.id && selected.kind === "route" && !selected.nodeId}
      className={cn("max-w-full truncate rounded text-left text-[12px] font-bold hover:underline", ROUTE_TONE[route.id].text)}
      data-testid={`map-route-${route.id}`}
    >
      <span className="sr-only">Route </span>
      {route.id}
      <span className="ml-1.5">{route.name}</span>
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
        <h3 className="text-[16px] font-bold tracking-[-0.2px]">Your route map</h3>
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
        className="overflow-auto bg-[radial-gradient(circle,#d5dee7_1px,transparent_1px)] [background-size:21px_21px] dark:bg-[radial-gradient(circle,rgba(255,255,255,0.12)_1px,transparent_1px)]"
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
                    <g key={r.id} className={ROUTE_TONE[r.id].line} fill="none" stroke="currentColor" strokeWidth={r.id === activeRoute ? 2.75 : 1.75}>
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
                    <div className="absolute flex" style={{ left: c.c1, top: top - 22, width: c.step }}>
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
