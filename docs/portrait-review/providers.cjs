// Local test. Public search and model are both stubbed, with an isolated HOME.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const root = fs.mkdtempSync("/tmp/ga-portrait-test-");
process.env.HOME = root;
let calls = 0;
global.fetch = async (url, opts) => {
  calls++;
  assert.equal(opts.redirect, "error");
  if (calls === 1) {
    const u = new URL(url);
    assert.equal(u.hostname, "api.openverse.org");
    assert.equal(u.searchParams.get("q"), '"Ryan Mancini"');
    assert.equal(u.searchParams.get("license_type"), "commercial");
    return Response.json({
      results: [
        {
          title: "Unrelated",
          creator: null,
          foreign_landing_url: "https://example.org/",
          license: "by",
          license_url: null,
        },
      ],
    });
  }
  assert.equal(url, "http://127.0.0.1:11434/api/chat");
  assert.equal(JSON.parse(opts.body).model, "test-local");
  return Response.json({ message: { content: '{"review":[]}' } });
};
process.on("beforeExit", () => assert.equal(calls, 2));
