import assert from "node:assert/strict";
import { buckets, latestPublication } from "../../shared/brief-trust";
assert.equal(buckets([{ score: 69 }]).high.length, 0);
assert.deepEqual(buckets([70, 69, 40, 39].map((score) => ({ score }))), {
  high: [{ score: 70 }],
  watch: [{ score: 69 }, { score: 40 }],
});
assert.equal(latestPublication([]), null);
assert.equal(
  latestPublication([
    { publishedAt: null },
    { publishedAt: new Date("2026-01-01") },
  ]),
  "2026-01-01T00:00:00.000Z",
);
