import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { Panel, PanelHead, TEXT_LINK } from "@/components/workspace";
import {
  CHAMBER_LABEL,
  MEETINGS_REFRESH_MS,
  etDayKey,
  etTime,
  fetchMeetingsWithStatus,
  isCanceled,
  meetingUrl,
  readChamber,
  sessionStatus,
  shortDay,
  type CommitteeMeeting,
  type CongressionalCalendar,
} from "@/pages/congressional-schedules";

// The next few committee meetings, for the chamber last picked on the Hearings
// page. Same queries (and cache) as that page.
export function CapitolCalendar() {
  const chamber = readChamber();
  const calendar = useQuery<CongressionalCalendar>({ queryKey: ["/api/congress/schedule/calendar"] });
  const { data, isLoading, isError, refetch } = useQuery<{ meetings: CommitteeMeeting[]; stale: boolean }>({
    queryKey: ["/api/congress/schedule/committee-meetings", chamber],
    queryFn: () => fetchMeetingsWithStatus(chamber),
    staleTime: MEETINGS_REFRESH_MS,
    refetchInterval: MEETINGS_REFRESH_MS,
  });
  const today = etDayKey(new Date().toISOString())!;
  const next = (data?.meetings ?? [])
    .filter((m) => (etDayKey(m.date) ?? "") >= today && !isCanceled(m))
    .sort((a, b) => a.date!.localeCompare(b.date!))
    .slice(0, 3);
  const session = sessionStatus(calendar.data);

  return (
    <Panel testId="card-capitol-calendar">
      <PanelHead
        title="Capitol calendar"
        description={session}
        action={
          <Link href="/schedules" className={TEXT_LINK}>
            Open
          </Link>
        }
      />
      <div className="px-[17px] py-[14px]">
        <p className="mb-2 text-[13px] font-bold">Upcoming {CHAMBER_LABEL[chamber]} meetings</p>
        {isLoading ? (
          <div className="space-y-2" aria-label="Loading meetings">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : !data ? (
          <p className="text-[13px] text-muted-foreground">
            We couldn't load the schedule.{" "}
            <button type="button" className={TEXT_LINK} onClick={() => refetch()}>
              Try again
            </button>
          </p>
        ) : next.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">No committee meetings are on the calendar yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {next.map((m) => (
              <li key={m.eventId} className="text-[13px] leading-snug">
                <a href={meetingUrl(m)} target="_blank" rel="noopener noreferrer" className="line-clamp-2 font-medium hover:text-primary hover:underline">
                  {m.title || m.committees?.[0]?.name || "Committee meeting"}
                </a>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {shortDay(etDayKey(m.date)!)}, {etTime(m.date)} ET
                  {m.title && m.committees?.[0] && ` · ${m.committees[0].name}`}
                </p>
              </li>
            ))}
          </ul>
        )}
        {data && (data.stale || isError) && <p className="mt-2 text-[12px] text-muted-foreground">Congress.gov isn't answering. This is the last copy we loaded.</p>}
      </div>
    </Panel>
  );
}
