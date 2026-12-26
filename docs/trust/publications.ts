import assert from "node:assert/strict";
import { easternDay, publicationWindow, registerDate } from "../../shared/publication-window";

const incident = new Date("2026-12-26T00:22:00Z");
const scheduled = new Date("2026-12-28");
assert.equal(easternDay(incident), "2026-12-25");
assert.equal(registerDate("Federal Register", scheduled), "2026-12-28");
assert.equal(registerDate("federal_register", scheduled), "2026-12-28");
assert.equal(registerDate(null, scheduled), null);
assert.equal(registerDate("Federal Register", new Date(NaN)), null);
for (const hours of [48, 168]) {
  const { since, now, lastDay, firstDay } = publicationWindow(incident, hours);
  assert.equal(now.getTime() - since.getTime(), hours * 3600000);
  assert.equal(lastDay.toISOString(), "2026-12-25T00:00:00.000Z");
  assert.equal(firstDay.toISOString().slice(0, 10), hours === 48 ? "2026-12-23" : "2026-12-18");
  assert(scheduled > lastDay && scheduled > now);
}
for (const boundary of ["2026-12-28T05:00:00Z", "2026-07-08T04:00:00Z"]) {
  const midnight = new Date(boundary);
  const day = new Date(boundary.slice(0,10));
  assert(publicationWindow(new Date(+midnight - 1), 48).lastDay < day);
  assert.equal(+publicationWindow(midnight, 48).lastDay, +day);
}
