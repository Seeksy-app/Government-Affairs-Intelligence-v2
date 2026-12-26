import { useState } from "react";
import { STATES } from "@shared/casework";
import { Input } from "@/components/ui/input";
import snapshot from "./transition.json";

const clerk = "https://clerk.house.gov/member_info/UOLM-120.pdf";
const guide =
  "https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/";
const elections: Record<string, [string, string, string]> = {
  "AL-II": [
    "Barry Moore",
    "Certified canvass · Nov 23",
    "https://www.sos.alabama.gov/sites/default/files/election-2026/2026StateCertificationofGeneralElectionResults-Canvassing.pdf",
  ],
  "KS-II": [
    "Adam Hamilton",
    "Official totals · Nov 3 election",
    "https://sos.ks.gov/elections/26elec/2026-General-Election-Official-Vote-Totals.pdf",
  ],
  "MA-II": [
    "Edward J. Markey",
    "State election statistics · Nov 3 election",
    "https://electionstats.state.ma.us/elections/view/173531/",
  ],
  "NE-II": [
    "Pete Ricketts",
    "State canvass · Nov 3 election",
    "https://sos.nebraska.gov/sites/default/files/doc/elections/2026/2026_General_Canvass_Book.pdf",
  ],
  "SD-II": [
    "Mike Rounds",
    "Certified canvass · Nov 19",
    "https://sdsos.gov/elections-voting/upcoming-elections/general-information/2026%20Election%20Assets/General/2026GeneralElectionStateCanvassandCertificate.pdf",
  ],
  "CO-II": [
    "John Hickenlooper",
    "Certified abstract · Nov 27",
    "https://www.sos.state.co.us/pubs/elections/Results/2026/2026GeneralStateAbstractofResultsCast.pdf",
  ],
  "NC-II": [
    "Roy Cooper",
    "Certified abstract · Nov 24",
    "https://www.ncsbe.gov/results-data/election-results/historical-election-results-data#certified",
  ],
  "NJ-II": [
    "Cory Booker",
    "Official winner list · Dec 2",
    "https://www.nj.gov/state/elections/assets/pdf/election-results/2026/2026-official-general-results-us-senate.pdf",
  ],
  "NM-II": [
    "Ben R Lujan",
    "Official results · Nov 24",
    "https://electionresults.sos.nm.gov/resultsSW.aspx?type=FED&map=CTY",
  ],
  "AK-II": [
    "Mary Peltola",
    "Official results · Nov 23",
    "https://www.elections.alaska.gov/enr/26GENR/results/ElectionSummaryReportRPT.pdf",
  ],
};
const rows = [
  ...Object.entries(snapshot.house).map(([seat, name]) => ({
    seat,
    name,
    group: ["AS00", "DC00", "GU00", "MP00", "VI00", "PR00"].includes(seat)
      ? "Nonvoting"
      : "House",
    status:
      seat === "PR00"
        ? "Resident commissioner · preliminary"
        : seat.endsWith("00") &&
            !["AK", "DE", "ND", "SD", "VT", "WY"].includes(seat.slice(0, 2))
          ? "Delegate · preliminary"
          : "Voting seat · preliminary",
    href: clerk,
    source: "House Clerk · Dec 17",
  })),
  ...Object.entries(snapshot.continuing).map(([seat, name]) => ({
    seat,
    name,
    group: "Continuing",
    status:
      "Senate term through " +
      (seat.endsWith("-I") ? "2031" : "2029") +
      " · recheck service",
    href:
      "https://www.senate.gov/senators/Class_" + seat.split("-")[1] + ".htm",
    source: "Senate class list",
  })),
  ...snapshot.electionSeats.map((seat) => {
    const result = elections[seat];
    return {
      seat,
      name: result?.[0] ?? "Result unverified",
      group: result ? "State results" : "Pending",
      status: seat.endsWith("III")
        ? "Senate special election"
        : "Senate regular election",
      href: result?.[2] ?? guide,
      source: result?.[1] ?? "Find state results",
    };
  }),
];
export function TransitionPreview() {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("All");
  const matches = rows.filter(
    (r) =>
      (group === "All" || group === r.group) &&
      [r.name, r.seat, STATES[r.seat.slice(0, 2)]].some((v) =>
        v?.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 text-sm">
      <h2 className="ga-serif text-2xl font-semibold">
        120th Congress · transition preview
      </h2>
      <p>
        Read-only snapshot checked December 26, 2026. The new term starts at
        noon Eastern on January 3, 2027. Verify credentials and swearing-in
        individually. No entry here activates an office or assigns staff.
      </p>
      <p>
        The Clerk’s December 17 unofficial list covers 435 voting seats, five
        delegates and one resident commissioner. The Senate preview separates 65
        continuing terms from 35 election seats. State results have been checked
        for {rows.filter((r) => r.group === "State results").length}, with{" "}
        {rows.filter((r) => r.group === "Pending").length} still unverified
        here. All result dates below are in 2026.
      </p>
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label="Find a transition seat"
          placeholder="Name, state or seat"
          className="min-w-40 flex-1"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Seat group"
          className="rounded-md border bg-background p-2"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          {[
            "All",
            "House",
            "Nonvoting",
            "Continuing",
            "State results",
            "Pending",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <p role="status">
        {matches.length} matching seats · House district or Senate class
      </p>
      <ul
        aria-label="Transition seats"
        tabIndex={0}
        className="max-h-[54vh] divide-y overflow-y-auto rounded-lg border"
      >
        {matches.map((r) => (
          <li
            className="grid gap-1 p-3 md:grid-cols-[5rem_1fr_1fr_1fr]"
            key={r.seat}
          >
            <b>{r.seat}</b>
            <span className="font-medium">{r.name}</span>
            <span>{r.status}</span>
            <a
              href={r.href}
              className="text-primary underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              {r.source}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
