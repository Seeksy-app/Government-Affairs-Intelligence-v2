# 120th Congress preview · reviewed December 26, 2026

Read-only, separate from the 119th directory, Strategy, contacts and saved projects. Never promote these rows automatically. Verify the official chamber roll, credentials and each oath after the January 3 noon Eastern term boundary. Do not transfer committees, staff, telephone numbers or other relationships.

## House

[December 17 unofficial Clerk list](https://clerk.house.gov/member_info/UOLM-120.pdf) pages 1–12. 435 voting districts in 50 states, no reported vacancies. Additional entries are American Samoa, DC, Guam, Northern Mariana Islands and Virgin Islands delegates and the Puerto Rico resident commissioner. A listing does not imply a new election for the resident commissioner. District code 00 denotes a jurisdiction-wide seat. The extraction excludes the residence column. 441 unique seats and 441 distinct printed names.

## Senate

[Senate XML](https://www.senate.gov/general/contact_information/senators_cfm.xml) checked Dec 26 against [Class I](https://www.senate.gov/senators/Class_I.htm) dated Nov 10 and [Class III](https://www.senate.gov/senators/Class_III.htm) dated Dec 15. Class I has 33 continuing terms. Class III has 32 ordinary continuing terms, with FL and OH reserved for separate special-election verification. All 33 Class II seats use election evidence only. Seat identities use state and class. Source dates below are in 2026.

* Alaska, Mary Peltola, [official summary](https://www.elections.alaska.gov/enr/26GENR/results/ElectionSummaryReportRPT.pdf) p. 1, Nov 23, 50.14%.
* Colorado, John Hickenlooper, [certified abstract](https://www.sos.state.co.us/pubs/elections/Results/2026/2026GeneralStateAbstractofResultsCast.pdf), certificate and first table Nov 27, 60.50%.
* North Carolina, Roy Cooper, [certified composite](https://s3.amazonaws.com/dl.ncsbe.gov/State_Board_Meeting_Docs/2026-11-24/Canvass/State_Composite_Abstract_Report-Contest-redacted_NCH62_DA21_w.pdf) p. 1, Nov 24.
* New Jersey, Cory Booker, [official winner list](https://www.nj.gov/state/elections/assets/pdf/election-results/2026/2026-official-general-results-us-senate.pdf) p. 1, Dec 2.
* New Mexico, Ben R Lujan, [official federal results](https://electionresults.sos.nm.gov/resultsSW.aspx?type=FED&map=CTY) updated Nov 24, 2,204 of 2,204 precincts. Verify election date if the state rolls its site forward.

* AL, Barry Moore, [Certified canvass · Nov 23](https://www.sos.alabama.gov/sites/default/files/election-2026/2026StateCertificationofGeneralElectionResults-Canvassing.pdf), printed p. 3, 918,207 votes.
* KS, Adam Hamilton, [Official totals · Nov 3 election](https://sos.ks.gov/elections/26elec/2026-General-Election-Official-Vote-Totals.pdf), p. 1, 51.17%.
* MA, Edward J. Markey, [State election statistics · Nov 3 election](https://electionstats.state.ma.us/elections/view/173531/), U.S. Senate general election winner.
* NE, Pete Ricketts, [State canvass · Nov 3 election](https://sos.nebraska.gov/sites/default/files/doc/elections/2026/2026_General_Canvass_Book.pdf), pp. 12–13.
* SD, Mike Rounds, [Certified canvass · Nov 19](https://sdsos.gov/elections-voting/upcoming-elections/general-information/2026%20Election%20Assets/General/2026GeneralElectionStateCanvassandCertificate.pdf), PDF p. 2, 184,590 votes.

Official result tables and signed certifications are labeled separately. Twenty-five election seats remain unverified here. Pending indicates a gap in this review, not an unresolved state election. Use the [FEC guide](https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/) to locate state findings. No candidate names substituted from incumbency, nomination or news projections.

## Reproduction

From repository root, run python3 docs/transition/extract.py with the Clerk PDF, Senate XML and Class I and III HTML snapshots as positional files. Requires pdftotext. The Clerk input digest is pinned. Senate files change over time. Review any differences manually before updating. Run tsx docs/transition/smoke.ts with Playwright and Vite at 127.0.0.1:5189. Local workspace fixtures exercise the People menu, counts by category, delegate search and return to the dated office directory. No production writes.
