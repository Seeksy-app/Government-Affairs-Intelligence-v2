import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// A clickable map of the 50 states + D.C. (shapes in client/public/maps,
// built by script/us-map). The caller decides each state's fill; small
// Northeast states also get buttons beside the map.

interface Geometry {
  width: number;
  height: number;
  states: Array<{ code: string; name: string; d: string; label: [number, number] }>;
}

export const SMALL_STATES = ["VT", "NH", "MA", "RI", "CT", "NJ", "DE", "MD", "DC"];
export const MAP_EMPTY_FILL = "hsl(var(--muted))";
export const BLUE_STEPS = ["rgba(7,138,203,0.16)", "rgba(7,138,203,0.32)", "rgba(7,138,203,0.5)", "rgba(7,138,203,0.7)", "rgba(7,138,203,0.92)"];

/** Five-step fill for a count; square root so one big state doesn't wash out the rest. */
export function stepFill(v: number, max: number, steps = BLUE_STEPS): string {
  if (v <= 0 || max <= 0) return MAP_EMPTY_FILL;
  return steps[Math.min(4, Math.floor((Math.sqrt(v) / Math.sqrt(max)) * 4.999))];
}

const LABEL_NUDGE: Record<string, [number, number]> = {
  FL: [12, 6], LA: [-8, 0], MI: [10, 18], KY: [4, 2], HI: [6, 4], ID: [0, 12], CA: [-6, 0], VA: [4, 2],
};

function isDark(fill: string): boolean {
  if (fill.startsWith("#")) return true;
  const m = fill.match(/,(0\.\d+)\)$/);
  return !!m && Number(m[1]) >= 0.6;
}

export function useStateNames(): Record<string, string> {
  const { data } = useQuery<Geometry>({ queryKey: ["/maps/us-states.json"], staleTime: Infinity });
  return Object.fromEntries((data?.states ?? []).map((s) => [s.code, s.name]));
}

export function UsMap({
  fillFor,
  selected,
  onPick,
  ringed,
  describe,
  badgeFor,
}: {
  fillFor: (code: string) => string;
  selected: string | null;
  onPick: (code: string) => void;
  /** States drawn with a solid Signal Blue ring (e.g. "has an AI law"). */
  ringed?: Set<string>;
  /** One line for the hover readout. */
  describe?: (code: string) => string;
  /** Number shown on the small-state buttons. */
  badgeFor?: (code: string) => number;
}) {
  const { data: geo } = useQuery<Geometry>({ queryKey: ["/maps/us-states.json"], staleTime: Infinity });
  const [hover, setHover] = useState<string | null>(null);
  const shown = hover ?? selected;
  const name = (code: string) => geo?.states.find((s) => s.code === code)?.name ?? code;

  return (
    <div>
      <p className="mb-2 min-h-5 text-sm font-semibold" aria-live="polite">
        {shown ? (
          <>
            {name(shown)}
            {describe && <span className="font-normal text-muted-foreground"> — {describe(shown)}</span>}
          </>
        ) : (
          <span className="font-normal text-muted-foreground">Hover or click a state</span>
        )}
      </p>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          {!geo ? (
            <Skeleton className="aspect-[975/610] w-full" />
          ) : (
            <svg viewBox={`0 0 ${geo.width} ${geo.height}`} className="h-auto w-full select-none" role="group" aria-label="Map of the United States">
              {geo.states.map((st) => {
                const isSel = selected === st.code;
                return (
                  <path
                    key={st.code}
                    d={st.d}
                    fill={fillFor(st.code)}
                    stroke={isSel ? "#14253D" : "hsl(var(--card))"}
                    strokeWidth={isSel ? 2.5 : 1}
                    strokeLinejoin="round"
                    className={cn(
                      "cursor-pointer outline-none transition-[filter] duration-150 hover:brightness-90 focus-visible:brightness-90 dark:hover:brightness-125",
                      isSel && "dark:stroke-white",
                    )}
                    tabIndex={0}
                    role="button"
                    aria-label={`${st.name}${describe ? `: ${describe(st.code)}` : ""}`}
                    aria-pressed={isSel}
                    onMouseEnter={() => setHover(st.code)}
                    onMouseLeave={() => setHover((h) => (h === st.code ? null : h))}
                    onFocus={() => setHover(st.code)}
                    onBlur={() => setHover((h) => (h === st.code ? null : h))}
                    onClick={() => onPick(st.code)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onPick(st.code);
                      }
                    }}
                    data-state={st.code}
                  />
                );
              })}
              {ringed &&
                geo.states
                  .filter((st) => ringed.has(st.code))
                  .map((st) => <path key={`r-${st.code}`} d={st.d} fill="none" stroke="#078ACB" strokeWidth={2.5} pointerEvents="none" />)}
              {geo.states
                .filter((st) => !SMALL_STATES.includes(st.code))
                .map((st) => (
                  <text
                    key={`t-${st.code}`}
                    x={st.label[0] + (LABEL_NUDGE[st.code]?.[0] ?? 0)}
                    y={st.label[1] + (LABEL_NUDGE[st.code]?.[1] ?? 0)}
                    textAnchor="middle"
                    dominantBaseline="central"
                    pointerEvents="none"
                    className={cn("text-[11px] font-semibold", isDark(fillFor(st.code)) ? "fill-white" : "fill-foreground/70")}
                  >
                    {st.code}
                  </text>
                ))}
            </svg>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-9 lg:w-[104px] lg:grid-cols-1" aria-label="Small states">
          {SMALL_STATES.map((code) => {
            const n = badgeFor?.(code) ?? 0;
            return (
              <button
                key={code}
                type="button"
                onClick={() => onPick(code)}
                onMouseEnter={() => setHover(code)}
                onMouseLeave={() => setHover((h) => (h === code ? null : h))}
                className={cn(
                  "flex items-center gap-2 rounded-md border px-2 py-1 text-left text-xs font-semibold transition-colors hover:bg-muted",
                  selected === code && "border-[#14253D] ring-1 ring-[#14253D] dark:border-white dark:ring-white",
                  ringed?.has(code) && "border-[#078ACB]",
                )}
              >
                <span className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-border" style={{ background: fillFor(code) }} aria-hidden />
                {code}
                {n > 0 && <span className="ml-auto font-normal tabular-nums text-muted-foreground">{n.toLocaleString()}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
