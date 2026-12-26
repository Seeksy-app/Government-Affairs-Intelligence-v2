// Federal Register publication_date is a civil date stored at UTC midnight.
// Compare civil days in DC, without assuming a fixed offset across DST.
export const registerSources = ["Federal Register", "federal_register"];
export function easternDay(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"].map(k => parts.find(p => p.type === k)!.value).join("-");
}

export function registerDate(source: string | null | undefined, date: Date) {
  return source && registerSources.includes(source) && Number.isFinite(date.getTime())
    ? date.toISOString().slice(0, 10) : null;
}

export function publicationWindow(now: Date, hours: number) {
  const since = new Date(now.getTime() - hours * 3600000);
  return {
    since, now,
    firstDay: new Date(easternDay(since)),
    lastDay: new Date(easternDay(now)),
  };
}
