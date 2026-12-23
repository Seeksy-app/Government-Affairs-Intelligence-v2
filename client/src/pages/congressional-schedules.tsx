import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertTriangle,
  Building,
  Check,
  ExternalLink,
  FileText,
  MapPin,
  MoreHorizontal,
  Plane,
  PlayCircle,
  RefreshCw,
  Search,
  Share2,
  X,
} from "lucide-react";
import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  getDaysInYear,
  isWeekend,
  parseISO,
} from "date-fns";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { ClientPortal } from "@shared/schema";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";

export interface CommitteeMeeting {
  eventId: number;
  chamber: string;
  congress: number;
  type: string | null;
  meetingStatus: string | null;
  date: string | null;
  updateDate?: string | null;
  title: string | null;
  location?: { room?: string; building?: string } | null;
  committees?: Array<{ name: string; systemCode?: string }>;
  witnesses?: Array<{ name: string; position?: string; organization?: string }>;
  videoUrl?: string | null;
  documentCount?: number;
  hasTranscript?: boolean;
}

interface FloorActivity {
  source: string;
  items: Array<{
    title: string;
    link: string;
    pubDate: string;
    content?: string;
  }>;
  error?: string;
}

interface CalendarPeriod {
  start: string;
  end: string;
  type: "session" | "recess";
  description: string;
}

export interface CongressionalCalendar {
  congress: number;
  session: number;
  year: number;
  periods: CalendarPeriod[];
  notes: string[];
  currentPeriod: CalendarPeriod | null;
  nextPeriod: CalendarPeriod | null;
  today: string;
}

export type Chamber = "house" | "senate";
type When = "upcoming" | "past";
type TypeFilter = "all" | "hearing" | "markup" | "other";

const CHAMBER_KEY = "ga.hearings.chamber";
export const CHAMBER_LABEL: Record<Chamber, string> = { house: "House", senate: "Senate" };

const BAND_TAB =
  "rounded-md px-3 py-1 text-white/75 hover:text-white data-[state=active]:bg-white data-[state=active]:text-[#14253D] data-[state=active]:shadow-sm";
const BAND_FILTER =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-white/75 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 aria-pressed:bg-white aria-pressed:text-[#14253D] aria-pressed:shadow-sm";
const CHIP =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm";

// Hearings are scheduled in Washington time; show and group them in Eastern
// time whatever the reader's own time zone is.
const ET = "America/New_York";
const etDayFmt = new Intl.DateTimeFormat("en-US", { timeZone: ET, year: "numeric", month: "2-digit", day: "2-digit" });
const etTimeFmt = new Intl.DateTimeFormat("en-US", { timeZone: ET, hour: "numeric", minute: "2-digit" });

export function etDayKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // Build YYYY-MM-DD from parts so the locale's date pattern can't change it.
  const parts = etDayFmt.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function etTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : etTimeFmt.format(d);
}

export function shortDay(dateStr: string): string {
  return format(parseISO(dateStr), "EEE, MMM d");
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

// House types: Hearing / Markup / Meeting. Senate types: Open|Closed Hearing
// and Open|Closed Business Meeting, which is where Senate committees vote on
// bills and nominations, so it sits with markups.
function typeOf(m: CommitteeMeeting): Exclude<TypeFilter, "all"> {
  const t = (m.type || "").toLowerCase();
  if (t.includes("hearing")) return "hearing";
  if (t.includes("markup") || t.includes("business meeting")) return "markup";
  if (/^(?:\w+\s)?hearings?\b/i.test((m.title || "").trim())) return "hearing";
  return "other";
}

export function isCanceled(m: CommitteeMeeting) {
  return (m.meetingStatus || "").toLowerCase() === "canceled" || (m.meetingStatus || "").toLowerCase() === "cancelled";
}

export function meetingUrl(m: CommitteeMeeting) {
  return `https://www.congress.gov/event/${m.congress || 119}th-congress/${(m.chamber || "house").toLowerCase()}-event/${m.eventId}`;
}

export function sessionStatus(cal: CongressionalCalendar | undefined): string | null {
  if (!cal) return null;
  const cur = cal.currentPeriod;
  const next = cal.nextPeriod;
  if (cur?.type === "session") return "In session · Members in D.C.";
  if (cur?.type === "recess") {
    return next?.type === "session" ? `Recess · back ${shortDay(next.start)}` : "Recess · Members in districts";
  }
  if (next) {
    return next.type === "session" ? `Back in session ${shortDay(next.start)}` : `Recess from ${shortDay(next.start)}`;
  }
  return null;
}

export const MEETINGS_REFRESH_MS = 10 * 60 * 1000;

export async function fetchMeetingsWithStatus(chamber: Chamber, fresh = false): Promise<{ meetings: CommitteeMeeting[]; stale: boolean }> {
  const params = new URLSearchParams({ chamber, limit: "40" });
  if (fresh) params.set("fresh", "1");
  const res = await fetch(`/api/congress/schedule/committee-meetings?${params}`, { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status}: Failed to fetch committee meetings`);
  // X-Data-Stale: Congress.gov failed and the server sent its last good copy.
  return { meetings: await res.json(), stale: res.headers.get("X-Data-Stale") === "1" };
}


export function readChamber(): Chamber {
  try {
    return localStorage.getItem(CHAMBER_KEY) === "senate" ? "senate" : "house";
  } catch {
    return "house";
  }
}

export default function CongressionalSchedules() {
  const [chamber, setChamber] = useState<Chamber>(readChamber);
  const [activeTab, setActiveTab] = useState("committee");
  const [searchText, setSearchText] = useState("");
  const [when, setWhen] = useState<When>("upcoming");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [refreshing, setRefreshing] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    try {
      localStorage.setItem(CHAMBER_KEY, chamber);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  }, [chamber]);

  const calendarQuery = useQuery<CongressionalCalendar>({ queryKey: ["/api/congress/schedule/calendar"] });
  const calendarData = calendarQuery.data;

  const meetingsKey = ["/api/congress/schedule/committee-meetings", chamber] as const;
  // Data carries the server's stale flag so the "last copy" notice shows for
  // automatic reloads too, until a clean load clears it.
  const meetingsQuery = useQuery<{ meetings: CommitteeMeeting[]; stale: boolean }>({
    queryKey: meetingsKey,
    queryFn: () => fetchMeetingsWithStatus(chamber),
    // Match the server's 10-minute cache so an open page picks up moved or
    // canceled hearings. No placeholder across chambers: showing House rows
    // under a Senate heading (with live share actions) would mislead.
    staleTime: MEETINGS_REFRESH_MS,
    refetchInterval: MEETINGS_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const meetings = meetingsQuery.data?.meetings;
  const meetingsStale = !!meetingsQuery.data?.stale || (meetingsQuery.isError && !!meetings);

  const floorQuery = useQuery<FloorActivity[]>({ queryKey: ["/api/congress/schedule/leadership"] });

  const { data: portals } = useQuery<ClientPortal[]>({ queryKey: ["/api/portals"] });
  const { data: meetingAssignments, refetch: refetchAssignments } = useQuery<any[]>({
    queryKey: ["/api/congress/meetings/assignments"],
  });

  const assignToPortal = useMutation({
    mutationFn: async ({ meeting, portalId }: { meeting: CommitteeMeeting; portalId: string }) => {
      const committees = meeting.committees?.map((c) => c.name).join(", ") || "";
      const location = meeting.location ? `${meeting.location.room || ""} ${meeting.location.building || ""}`.trim() : "";
      const meetingChamber = (meeting.chamber || chamber).toLowerCase();
      return apiRequest("POST", `/api/congress/meetings/${meeting.eventId}/${meetingChamber}/assign-portal`, {
        portalId,
        congress: meeting.congress || 119,
        title: meeting.title || "",
        meetingDate: meeting.date || "",
        committees,
        location,
      });
    },
    onSuccess: () => {
      toast({ title: "Shared to the client portal" });
      refetchAssignments();
    },
    onError: (error: Error) => {
      toast({ title: "Couldn't share that meeting", description: error.message, variant: "destructive" });
    },
  });

  const isAssigned = (m: CommitteeMeeting, portalId: string) => {
    const ch = (m.chamber || chamber).toLowerCase();
    return !!meetingAssignments?.some(
      (a) => a.eventId === m.eventId && a.portalId === portalId && a.chamber?.toLowerCase() === ch,
    );
  };

  const refreshAll = async () => {
    setRefreshing(true);
    try {
      calendarQuery.refetch();
      floorQuery.refetch();
      const result = await fetchMeetingsWithStatus(chamber, true);
      // Drop any poll still in flight so its older answer can't overwrite this one.
      await queryClient.cancelQueries({ queryKey: meetingsKey });
      queryClient.setQueryData(meetingsKey, result);
      const stale = result.stale;
      if (stale) {
        toast({ title: "Congress.gov didn't answer", description: "Showing the last copy we loaded. Try again in a moment." });
      }
    } catch {
      toast({ title: "Couldn't refresh the schedule", description: "Showing the last copy. Try again in a moment.", variant: "destructive" });
    } finally {
      setRefreshing(false);
    }
  };

  // ---- Committee meetings: split by Eastern day, then filter ----
  const todayKey = etDayKey(new Date().toISOString()) as string;
  const tomorrowKey = format(addDays(parseISO(todayKey), 1), "yyyy-MM-dd");

  const { upcoming, past } = useMemo(() => {
    const up: CommitteeMeeting[] = [];
    const pa: CommitteeMeeting[] = [];
    for (const m of meetings ?? []) {
      const k = etDayKey(m.date);
      if (!k || k >= todayKey) up.push(m);
      else pa.push(m);
    }
    up.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    pa.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return { upcoming: up, past: pa };
  }, [meetings, todayKey]);

  const pool = when === "upcoming" ? upcoming : past;
  const q = searchText.trim().toLowerCase();
  const searched = useMemo(
    () =>
      q
        ? pool.filter(
            (m) =>
              m.title?.toLowerCase().includes(q) ||
              m.committees?.some((c) => c.name.toLowerCase().includes(q)) ||
              m.witnesses?.some((w) => w.name.toLowerCase().includes(q) || w.organization?.toLowerCase().includes(q)),
          )
        : pool,
    [pool, q],
  );
  const typeCounts = useMemo(() => {
    const c = { all: searched.length, hearing: 0, markup: 0, other: 0 };
    for (const m of searched) c[typeOf(m)]++;
    return c;
  }, [searched]);
  const visible = typeFilter === "all" ? searched : searched.filter((m) => typeOf(m) === typeFilter);

  const groups = useMemo(() => {
    const out: { key: string; items: CommitteeMeeting[] }[] = [];
    for (const m of visible) {
      const k = etDayKey(m.date) ?? "tba";
      const last = out[out.length - 1];
      if (last && last.key === k) last.items.push(m);
      else out.push({ key: k, items: [m] });
    }
    return out;
  }, [visible]);

  const dayLabel = (key: string) => {
    if (key === "tba") return { title: "Date to be announced", hint: null as string | null };
    const title = format(parseISO(key), "EEEE, MMMM d");
    const hint = key === todayKey ? "Today" : key === tomorrowKey ? "Tomorrow" : null;
    return { title, hint };
  };

  // ---- Header stats (only once the data they describe has loaded) ----
  const activeUpcoming = upcoming.filter((m) => !isCanceled(m));
  const status = sessionStatus(calendarData);
  const stats = (
    [
      status ? { label: status, tone: "primary", testId: "stat-session-status" } : null,
      meetings
        ? {
            label: `${activeUpcoming.length} ${CHAMBER_LABEL[chamber]} ${activeUpcoming.length === 1 ? "meeting" : "meetings"} ahead`,
            testId: "stat-meetings-ahead",
          }
        : null,
      meetings
        ? (() => {
            const h = activeUpcoming.filter((m) => typeOf(m) === "hearing").length;
            return { label: `${h} ${h === 1 ? "hearing" : "hearings"}`, testId: "stat-hearings" };
          })()
        : null,
      meetings
        ? (() => {
            const w = activeUpcoming.reduce((n, m) => n + (m.witnesses?.length ?? 0), 0);
            return w > 0 ? { label: `${w} ${w === 1 ? "witness" : "witnesses"}`, testId: "stat-witnesses" } : null;
          })()
        : null,
    ] as (HeaderStat | null)[]
  ).filter((x): x is HeaderStat => x !== null);

  const chamberLabel = CHAMBER_LABEL[chamber];
  const filtersOn = q.length > 0 || typeFilter !== "all";

  return (
    <PageShell>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <PageHeader
          variant="band"
          icon="hearings"
          eyebrow="Legislation"
          title="Hearings & Schedules"
          description="Committee hearings, the session calendar and floor business, so you know when members are in town."
          stats={stats}
          actions={
            <>
              <div className="flex rounded-lg bg-white/10 p-1" role="group" aria-label="Chamber">
                {(["house", "senate"] as Chamber[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={BAND_FILTER}
                    aria-pressed={chamber === c}
                    onClick={() => setChamber(c)}
                    data-testid={`button-chamber-${c}`}
                  >
                    {CHAMBER_LABEL[c]}
                  </button>
                ))}
              </div>
              <Button variant="outline" onClick={refreshAll} disabled={refreshing} data-testid="button-refresh-schedule">
                <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </>
          }
        >
          <TabsList className="h-auto max-w-full flex-wrap justify-start bg-white/10 p-1" aria-label="Schedule views">
            <TabsTrigger value="committee" className={BAND_TAB} data-testid="tab-committee">
              Committee meetings
              {meetings && <span className="ml-1.5 tabular-nums opacity-70">{activeUpcoming.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="calendar" className={BAND_TAB} data-testid="tab-calendar">
              Session calendar
            </TabsTrigger>
            <TabsTrigger value="floor" className={BAND_TAB} data-testid="tab-floor">
              On the floor today
            </TabsTrigger>
          </TabsList>
        </PageHeader>

        {/* ---------------- Committee meetings ---------------- */}
        <TabsContent value="committee" className="mt-0 space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-sm lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search committee, topic or witness"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="pl-9 pr-9"
                aria-label="Search committee meetings"
                data-testid="input-meeting-search"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="When">
                <button type="button" className={CHIP} aria-pressed={when === "upcoming"} onClick={() => setWhen("upcoming")} data-testid="button-when-upcoming">
                  Coming up
                  {meetings && <span className="tabular-nums opacity-70">{upcoming.length}</span>}
                </button>
                <button type="button" className={CHIP} aria-pressed={when === "past"} onClick={() => setWhen("past")} data-testid="button-when-past">
                  Recent
                  {meetings && <span className="tabular-nums opacity-70">{past.length}</span>}
                </button>
              </div>
              <div className="flex flex-wrap rounded-lg bg-muted p-1" role="group" aria-label="Meeting type">
                {(
                  [
                    ["all", "All"],
                    ["hearing", "Hearings"],
                    ["markup", "Markups & votes"],
                    ["other", "Other"],
                  ] as [TypeFilter, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={CHIP}
                    aria-pressed={typeFilter === id}
                    onClick={() => setTypeFilter(id)}
                    data-testid={`button-type-${id}`}
                  >
                    {label}
                    {meetings && <span className="tabular-nums opacity-70">{typeCounts[id]}</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {meetingsStale && meetings && (
            <p className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300" role="status">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Congress.gov didn't fully answer, so some meetings may be missing or out of date. We'll try again in a minute.
            </p>
          )}

          {!meetings && meetingsQuery.isLoading ? (
            <MeetingListSkeleton />
          ) : !meetings && meetingsQuery.isError ? (
            <LoadError what="committee meetings" onRetry={() => meetingsQuery.refetch()} />
          ) : meetings && meetings.length === 0 ? (
            <EmptyState
              icon="hearings"
              title={`No ${chamberLabel} committee meetings posted`}
              description="Committees post hearing notices about a week ahead. They'll show up here as soon as Congress.gov has them."
              testId="empty-meetings"
            />
          ) : visible.length === 0 ? (
            filtersOn ? (
              <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" data-testid="no-match-meetings">
                <p className="text-base font-semibold text-foreground">
                  {q ? <>No {when === "upcoming" ? "upcoming" : "recent"} meetings match “{searchText.trim()}”</> : "No meetings of that type"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Try another word, or look at {when === "upcoming" ? "recent" : "upcoming"} meetings.
                </p>
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchText("");
                      setTypeFilter("all");
                    }}
                  >
                    Clear filters
                  </Button>
                  <Button variant="ghost" onClick={() => setWhen(when === "upcoming" ? "past" : "upcoming")}>
                    See {when === "upcoming" ? "recent" : "upcoming"} meetings
                  </Button>
                </div>
              </div>
            ) : (
              <EmptyState
                icon="hearings"
                title={when === "upcoming" ? `Nothing on the ${chamberLabel} schedule yet` : "No recent meetings"}
                description={
                  when === "upcoming"
                    ? "Committees usually post hearing notices about a week ahead. Check back, or look at what happened recently."
                    : "Meetings from the last few weeks will show up here."
                }
                action={
                  when === "upcoming" && past.length > 0 ? (
                    <Button variant="outline" onClick={() => setWhen("past")}>
                      See recent meetings
                    </Button>
                  ) : undefined
                }
                testId="empty-meetings-when"
              />
            )
          ) : (
            <div className="space-y-6">
              <SectionHeader
                title={`${when === "upcoming" ? "Coming up" : "Recent"} in the ${chamberLabel}`}
                count={visible.length}
                description="Times are Eastern. From Congress.gov, refreshed every 10 minutes."
                className="mb-0"
              />
              {groups.map((g) => {
                const { title, hint } = dayLabel(g.key);
                return (
                  <section key={g.key} aria-label={title}>
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                      {title}
                      {hint && (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary">
                          {hint}
                        </span>
                      )}
                      <span className="text-xs font-normal text-muted-foreground">
                        {g.items.length} {g.items.length === 1 ? "meeting" : "meetings"}
                      </span>
                    </h3>
                    <div className="grid gap-3 xl:grid-cols-2">
                      {g.items.map((m) => (
                        <MeetingCard
                          key={`${m.chamber}-${m.eventId}`}
                          meeting={m}
                          portals={portals}
                          isAssigned={(pid) => isAssigned(m, pid)}
                          onAssign={(pid) => assignToPortal.mutate({ meeting: m, portalId: pid })}
                          assigning={assignToPortal.isPending}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ---------------- Session calendar ---------------- */}
        <TabsContent value="calendar" className="mt-0">
          {calendarQuery.isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading calendar">
              <Skeleton className="h-24 w-full rounded-xl" />
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : calendarQuery.isError || !calendarData?.periods?.length ? (
            <LoadError what="the session calendar" onRetry={() => calendarQuery.refetch()} />
          ) : (
            <SessionCalendar cal={calendarData} />
          )}
        </TabsContent>

        {/* ---------------- Floor today ---------------- */}
        <TabsContent value="floor" className="mt-0">
          <FloorToday
            feeds={floorQuery.data}
            loading={floorQuery.isLoading}
            error={floorQuery.isError}
            onRetry={() => floorQuery.refetch()}
            cal={calendarData}
          />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}

// ---------------------------------------------------------------------------

const TYPE_STYLE: Record<Exclude<TypeFilter, "all">, string> = {
  hearing: "bg-primary/10 text-primary",
  markup: "bg-[#A53B39]/10 text-[#A53B39] dark:bg-[#A53B39]/25 dark:text-[#F0A5A2]",
  other: "bg-muted text-muted-foreground",
};

function MeetingCard({
  meeting: m,
  portals,
  isAssigned,
  onAssign,
  assigning,
}: {
  meeting: CommitteeMeeting;
  portals: ClientPortal[] | undefined;
  isAssigned: (portalId: string) => boolean;
  onAssign: (portalId: string) => void;
  assigning: boolean;
}) {
  const [showAllWitnesses, setShowAllWitnesses] = useState(false);
  const canceled = isCanceled(m);
  const status = (m.meetingStatus || "").toLowerCase();
  const time = etTime(m.date);
  const committees = m.committees ?? [];
  const witnesses = m.witnesses ?? [];
  const shownWitnesses = showAllWitnesses ? witnesses : witnesses.slice(0, 3);
  const where = [m.location?.room ? `Room ${m.location.room}` : null, m.location?.building].filter(Boolean).join(", ");
  const kind = typeOf(m);

  return (
    <article
      className={`flex gap-4 rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md ${canceled ? "opacity-70" : ""}`}
      data-testid={`meeting-card-${m.eventId}`}
    >
      <div
        className="flex w-[4.5rem] shrink-0 flex-col items-center justify-center self-start rounded-lg bg-[#14253D] px-1.5 py-2.5 text-center text-white shadow-sm dark:bg-white/10"
        aria-hidden
      >
        <span className="text-[15px] font-bold leading-none tabular-nums">{time ? time.replace(/\s?[AP]M$/i, "") : "TBA"}</span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-white/70">
          {time ? `${/PM$/i.test(time) ? "PM" : "AM"} ET` : "Time"}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {m.type && (
              <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${TYPE_STYLE[kind]}`}>{m.type}</span>
            )}
            {m.meetingStatus && status !== "scheduled" && (
              <Badge
                variant="outline"
                className={
                  canceled
                    ? "border-transparent bg-muted text-xs text-muted-foreground line-through"
                    : "border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-400"
                }
              >
                {m.meetingStatus}
              </Badge>
            )}
            <span className="sr-only">{time ? `at ${time} Eastern` : "time to be announced"}</span>
          </div>
          <div className="-mr-2 -mt-1 flex shrink-0 items-center">
            <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
              <a
                href={meetingUrl(m)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open on Congress.gov"
                title="Open on Congress.gov"
                data-testid={`link-meeting-${m.eventId}`}
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Meeting actions" data-testid={`button-meeting-actions-${m.eventId}`}>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="flex items-center gap-2">
                  <Share2 className="h-4 w-4" />
                  Share to a client portal
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {portals && portals.length > 0 ? (
                  portals.map((portal) => {
                    const done = isAssigned(portal.id);
                    return (
                      <DropdownMenuItem
                        key={portal.id}
                        disabled={assigning || done}
                        onSelect={() => onAssign(portal.id)}
                        className="flex items-center justify-between gap-2"
                        data-testid={`menu-assign-meeting-portal-${portal.id}`}
                      >
                        <span className="truncate">{portal.name}</span>
                        {done && <Check className="h-4 w-4 shrink-0 text-primary" aria-label="Already shared" />}
                      </DropdownMenuItem>
                    );
                  })
                ) : (
                  <DropdownMenuItem disabled>No client portals yet</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <h4 className={`mt-1.5 text-[15px] font-semibold leading-snug text-foreground ${canceled ? "line-through decoration-muted-foreground/60" : ""}`}>
          {committees[0]?.name || `${CHAMBER_LABEL[(m.chamber || "house").toLowerCase() as Chamber] ?? ""} committee meeting`}
          {committees.length > 1 && (
            <span className="font-normal text-muted-foreground"> + {committees.length - 1} more</span>
          )}
        </h4>
        {m.title && <p className="mt-1 line-clamp-2 text-sm text-foreground/80">{m.title}</p>}

        {(where || (m.documentCount ?? 0) > 0 || m.videoUrl) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {where && (
              <span className="flex min-w-0 items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{where}</span>
              </span>
            )}
            {(m.documentCount ?? 0) > 0 && (
              <a href={meetingUrl(m)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-primary">
                <FileText className="h-3.5 w-3.5" aria-hidden />
                {m.documentCount} {m.documentCount === 1 ? "document" : "documents"}
              </a>
            )}
            {m.videoUrl && (
              <a href={m.videoUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-primary">
                <PlayCircle className="h-3.5 w-3.5" aria-hidden />
                Video
              </a>
            )}
          </div>
        )}

        {witnesses.length > 0 && (
          <div className="mt-3 border-t pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {witnesses.length} {witnesses.length === 1 ? "witness" : "witnesses"}
            </p>
            <ul className="mt-1.5 space-y-1">
              {shownWitnesses.map((w, i) => {
                const detail = [w.position, w.organization].filter(Boolean).join(", ");
                return (
                  <li key={i} className="text-sm leading-snug">
                    <span className="font-medium text-foreground">{w.name}</span>
                    {detail && <span className="text-muted-foreground"> · {detail}</span>}
                  </li>
                );
              })}
            </ul>
            {witnesses.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllWitnesses((v) => !v)}
                className="mt-1.5 text-xs font-medium text-primary hover:underline"
                aria-expanded={showAllWitnesses}
              >
                {showAllWitnesses ? "Show fewer" : `Show all ${witnesses.length}`}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function MeetingListSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading committee meetings">
      {[0, 1].map((g) => (
        <div key={g}>
          <Skeleton className="mb-2 h-4 w-48" />
          <div className="grid gap-3 xl:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-4 rounded-xl border bg-card p-4 shadow-sm">
                <Skeleton className="h-14 w-[4.5rem] shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" role="alert">
      <p className="text-base font-semibold text-foreground">We couldn't load {what}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">This is usually a brief hiccup on our side or at Congress.gov. Try again in a moment.</p>
      <Button variant="outline" className="mt-4" onClick={onRetry}>
        <RefreshCw className="mr-2 h-4 w-4" />
        Try again
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------

function SessionCalendar({ cal }: { cal: CongressionalCalendar }) {
  const [showEarlier, setShowEarlier] = useState(false);
  const today = cal.today;
  const periods = cal.periods;
  const firstAhead = periods.findIndex((p) => p.end >= today);
  const earlierCount = firstAhead === -1 ? periods.length : firstAhead;
  const shown = showEarlier || firstAhead === -1 ? periods : periods.slice(firstAhead);

  const sessionDaysLeft = useMemo(() => {
    let n = 0;
    for (const p of periods) {
      if (p.type !== "session" || p.end < today) continue;
      const start = p.start > today ? p.start : today;
      n += eachDayOfInterval({ start: parseISO(start), end: parseISO(p.end) }).filter((d) => !isWeekend(d)).length;
    }
    return n;
  }, [periods, today]);

  const next = cal.nextPeriod;
  const daysToNext = next ? differenceInCalendarDays(parseISO(next.start), parseISO(today)) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <SectionHeader
          title={`${cal.year} congressional calendar`}
          description={`${ordinal(cal.congress)} Congress, ${ordinal(cal.session)} session. Blue weeks are in D.C.; gray weeks are district work periods.`}
          className="mb-0"
        />
        <YearStrip cal={cal} />

        {earlierCount > 0 && firstAhead !== -1 && (
          <button
            type="button"
            onClick={() => setShowEarlier((v) => !v)}
            className="text-sm font-medium text-primary hover:underline"
            aria-expanded={showEarlier}
            data-testid="button-show-earlier-periods"
          >
            {showEarlier ? "Hide earlier periods" : `Show ${earlierCount} earlier ${earlierCount === 1 ? "period" : "periods"} this year`}
          </button>
        )}

        <ol className="grid gap-2 md:grid-cols-2">
          {shown.map((p) => {
            const current = p.start <= today && p.end >= today;
            const done = p.end < today;
            const session = p.type === "session";
            return (
              <li
                key={`${p.start}-${p.end}`}
                className={`flex items-center gap-3 overflow-hidden rounded-xl border bg-card p-3 pl-0 shadow-sm ${current ? "ring-2 ring-primary/50" : ""} ${done ? "opacity-60" : ""}`}
                data-testid={`calendar-period-${p.start}`}
              >
                <span aria-hidden className={`h-10 w-1.5 shrink-0 rounded-r ${session ? "bg-[#078ACB]" : "bg-foreground/20"}`} />
                {session ? (
                  <Building className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                ) : (
                  <Plane className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-sm font-semibold text-foreground">
                    <span className="truncate">{p.description}</span>
                    {current && (
                      <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-foreground">Now</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(parseISO(p.start), "MMM d")} – {format(parseISO(p.end), "MMM d")}
                  </p>
                </div>
                <span
                  className={`mr-3 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${session ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}
                >
                  {session ? "In D.C." : "In districts"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <aside className="space-y-4">
        {next && (
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-primary">Next up</p>
            <p className="mt-1 text-lg font-bold leading-tight text-foreground">{next.description}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {format(parseISO(next.start), "EEEE, MMMM d")}
              {daysToNext !== null && daysToNext >= 0 && (
                <> · {daysToNext === 0 ? "today" : daysToNext === 1 ? "tomorrow" : `in ${daysToNext} days`}</>
              )}
            </p>
          </div>
        )}
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <p className="text-3xl font-bold tabular-nums tracking-tight text-foreground">{sessionDaysLeft}</p>
          <p className="text-sm text-muted-foreground">
            weekdays left in session in {cal.year}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <h3 className="text-sm font-bold text-foreground">Planning meetings</h3>
          <div className="mt-3 space-y-3">
            <div className="flex items-start gap-2.5">
              <Building className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">In session:</span> members are in Washington. Hill meetings work best Tuesday to Thursday.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Plane className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">District work periods:</span> members are home. Good for local meetings, site visits and town halls.
              </p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function YearStrip({ cal }: { cal: CongressionalCalendar }) {
  const yearStart = new Date(cal.year, 0, 1);
  const days = getDaysInYear(yearStart);
  const pct = (dateStr: string) => (differenceInCalendarDays(parseISO(dateStr), yearStart) / days) * 100;
  const todayPct = pct(cal.today);
  const todayInYear = todayPct >= 0 && todayPct <= 100;

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="relative h-7 overflow-hidden rounded-md bg-muted" aria-hidden>
        {cal.periods.map((p) => {
          const left = Math.max(0, pct(p.start));
          const width = Math.max(0.3, pct(p.end) - pct(p.start) + 100 / days);
          return (
            <span
              key={`${p.start}-${p.end}`}
              title={`${p.description}: ${format(parseISO(p.start), "MMM d")} – ${format(parseISO(p.end), "MMM d")}`}
              className={`absolute inset-y-0 ${p.type === "session" ? "bg-[#078ACB]" : "bg-foreground/15"}`}
              style={{ left: `${left}%`, width: `${width}%` }}
            />
          );
        })}
        {todayInYear && (
          <span className="absolute inset-y-0 w-0.5 bg-[#14253D] dark:bg-white" style={{ left: `${todayPct}%` }} />
        )}
      </div>
      <div className="relative mt-1.5 h-4 text-[10px] font-medium uppercase tracking-wide text-muted-foreground" aria-hidden>
        {Array.from({ length: 12 }).map((_, i) => (
          <span key={i} className="absolute" style={{ left: `${(differenceInCalendarDays(new Date(cal.year, i, 1), yearStart) / days) * 100}%` }}>
            {format(new Date(cal.year, i, 1), "MMM")}
          </span>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#078ACB]" aria-hidden />
          In session
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-foreground/15" aria-hidden />
          District work period
        </span>
        {todayInYear && (
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-0.5 bg-[#14253D] dark:bg-white" aria-hidden />
            Today
          </span>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function FloorToday({
  feeds,
  loading,
  error,
  onRetry,
  cal,
}: {
  feeds: FloorActivity[] | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  cal: CongressionalCalendar | undefined;
}) {
  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Loading floor activity">
        {[0, 1].map((i) => (
          <div key={i} className="space-y-3 rounded-xl border bg-card p-5 shadow-sm">
            <Skeleton className="h-5 w-1/3" />
            {[0, 1, 2].map((j) => (
              <Skeleton key={j} className="h-12 w-full" />
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (error || !feeds) return <LoadError what="floor activity" onRetry={onRetry} />;

  const total = feeds.reduce((n, f) => n + (f.items?.length ?? 0), 0);
  const anyFailed = feeds.some((f) => f.error);
  const known = !!cal;
  const inSession = cal?.currentPeriod?.type === "session";
  const back = cal?.nextPeriod?.type === "session" ? cal.nextPeriod.start : null;

  if (total === 0 && !anyFailed) {
    return (
      <EmptyState
        icon="hearings"
        title="Nothing on the floor today"
        description={
          !known
            ? "Neither chamber has posted floor business yet. It shows up here as the House and Senate take up bills and nominations."
            : inSession
            ? "The House and Senate post bills and nominations here as they come up. Check back later in the day."
            : `Congress isn't meeting today. Floor business shows up here on days the chambers meet${back ? ` — next on ${format(parseISO(back), "EEEE, MMMM d")}` : ""}.`
        }
        testId="empty-floor"
      />
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {feeds.map((feed) => (
        <section key={feed.source} className="rounded-xl border bg-card p-5 shadow-sm" aria-label={feed.source}>
          <SectionHeader title={feed.source} count={feed.items?.length ?? 0} description="From Congress.gov's floor feed" />
          {feed.error ? (
            <p className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              We couldn't reach this feed. Try Refresh in a moment.
            </p>
          ) : feed.items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nothing posted yet today.</p>
          ) : (
            <ul className="space-y-2">
              {feed.items.map((item, i) => (
                <li key={`${item.link}-${i}`}>
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-lg border p-3 transition hover:border-primary/40 hover:bg-muted/40"
                    data-testid={`floor-item-${feed.source}-${i}`}
                  >
                    <span className="line-clamp-2 text-sm font-medium text-foreground">{item.title}</span>
                    {item.pubDate && !Number.isNaN(new Date(item.pubDate).getTime()) && (
                      <span className="mt-1 block text-xs text-muted-foreground">{format(new Date(item.pubDate), "MMM d, h:mm a")}</span>
                    )}
                    {item.content && <span className="mt-1.5 line-clamp-2 block text-sm text-muted-foreground">{item.content}</span>}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
