import { useQuery } from "@tanstack/react-query";
import { forecastIcon, shortDay, type DcOutlook, type WeatherWatchData } from "@/components/today/weather-watch";
import { Panel, PanelHead } from "@/components/workspace";

// Washington, D.C. at a glance for Today: today's forecast and OPM's federal
// operating status in the strip above the title, the days ahead in the rail.
// Shares its data with the Weather watch card (same query). AccuWeather
// requires the linked credit wherever its data appears.
function useDcOutlook() {
  const { data, isLoading } = useQuery<WeatherWatchData>({
    queryKey: ["/api/weather-watch"],
    staleTime: 10 * 60 * 1000,
    refetchInterval: 20 * 60 * 1000,
  });
  return { dc: data?.dc ?? null, isLoading };
}

function ForecastCredit({ dc }: { dc: DcOutlook }) {
  const accu = dc.provider === "accuweather";
  return (
    <a
      href={dc.providerUrl ?? (accu ? "https://www.accuweather.com" : "https://www.weather.gov")}
      target="_blank"
      rel="noopener noreferrer"
      className="underline-offset-2 hover:text-foreground hover:underline"
      data-testid="forecast-attribution"
    >
      {accu ? "AccuWeather" : "National Weather Service"}
    </a>
  );
}

function FederalStatus({ dc, isLoading }: { dc: DcOutlook | null; isLoading: boolean }) {
  const status = dc?.federalStatus;
  // Never assume "open": say so when we don't know.
  if (!status?.summary) {
    return <span data-testid="federal-status">Federal offices: {isLoading ? "checking…" : "status unavailable"}</span>;
  }
  const open = /^open$/i.test(status.summary.trim());
  return (
    <a
      href={status.url}
      target="_blank"
      rel="noopener noreferrer"
      title={status.message}
      className={`inline-flex items-center gap-1.5 font-semibold hover:underline ${
        open ? "text-[#267755] dark:text-emerald-300" : "text-[#A53B39] dark:text-[#F0A19F]"
      }`}
      data-testid="federal-status"
    >
      <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${open ? "bg-[#32815d]" : "bg-[#A53B39]"}`} aria-hidden />
      Federal offices: {status.summary}
    </a>
  );
}

const degrees = (d: { high: number | null; low: number | null }) =>
  [d.high !== null ? `High ${d.high}°` : null, d.low !== null ? `Low ${d.low}°` : null].filter(Boolean).join(" / ");

export function BannerWeather() {
  const { dc, isLoading } = useDcOutlook();
  const today = dc?.days[0];
  const TodayIcon = today ? forecastIcon(today) : null;

  return (
    <div className="shrink-0 min-[761px]:max-w-[68%] min-[761px]:text-right max-[760px]:shrink" data-testid="banner-weather">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-[761px]:justify-end">
        {dc && today && TodayIcon ? (
          <span className="inline-flex flex-wrap items-center gap-x-1.5 min-[761px]:justify-end" title={`${today.name}: ${today.short}`}>
            <TodayIcon className="h-4 w-4 max-[760px]:hidden" aria-hidden />
            Washington, DC · {today.short}, {degrees(today)}
            <span className="text-[11px]">
              (<ForecastCredit dc={dc} />)
            </span>
          </span>
        ) : (
          <span>Washington, DC{isLoading ? "" : " · forecast unavailable"}</span>
        )}
        <FederalStatus dc={dc} isLoading={isLoading} />
      </div>
      {dc?.hillNote && <p className="mt-1 font-semibold text-[#8d5b21] dark:text-amber-200">{dc.hillNote}</p>}
    </div>
  );
}

/** "Thu". Holidays come named ("Christmas Day"), so those use the date instead. */
function dayLabel(name: string, daysAhead: number) {
  if (/^(sun|mon|tue|wed|thu|fri|sat)/i.test(name)) return shortDay(name);
  return new Date(Date.now() + daysAhead * 86_400_000).toLocaleDateString("en-US", { weekday: "short", timeZone: "America/New_York" });
}

/** The rail's D.C. panel: the days ahead, and what OPM says about today. */
export function DcOutlookPanel() {
  const { dc, isLoading } = useDcOutlook();
  const ahead = dc?.days.slice(1, 5) ?? [];
  return (
    <Panel testId="card-dc-outlook">
      <PanelHead title="DC operational watch" />
      <div className="px-[17px] py-[14px] text-[13px]">
        {!dc ? (
          <p className="text-muted-foreground">
            {isLoading ? "Loading the forecast and federal status…" : "The forecast and federal status are unavailable right now."}
          </p>
        ) : (
          <>
            {dc.federalStatus?.message && <p className="mb-3 line-clamp-4 leading-snug text-muted-foreground">{dc.federalStatus.message}</p>}
            {ahead.length > 0 && (
              <ul className="grid grid-cols-4 gap-1.5">
                {ahead.map((d, i) => {
                  const Icon = forecastIcon(d);
                  return (
                    <li
                      key={d.name}
                      title={`${d.name}: ${d.short}`}
                      className={`flex flex-col items-center rounded-md py-1.5 ${d.hazard ? "bg-[#f5ebdc] text-[#8d5b21] dark:bg-amber-400/15 dark:text-amber-200" : "bg-muted/60"}`}
                    >
                      <span className="text-[11px] font-semibold">{dayLabel(d.name, i + 1)}</span>
                      <Icon className="my-1 h-4 w-4" aria-hidden />
                      <span className="sr-only">{d.short}</span>
                      <span className="text-[13px] font-bold tabular-nums">{d.high ?? d.low}°</span>
                      {d.precipChance !== null && d.precipChance >= 30 && (
                        <span className="text-[11px] font-semibold text-primary">
                          {d.precipChance}%<span className="sr-only"> chance of precipitation</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {dc.headline && <p className="mt-3 leading-snug text-muted-foreground">{dc.headline}</p>}
            {dc.days.length > 0 && (
              <p className="mt-3 text-[11px] text-muted-foreground">
                Forecast: <ForecastCredit dc={dc} />
              </p>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
