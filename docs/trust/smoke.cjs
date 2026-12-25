const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => console.error(e.message.slice(0, 150)));
    let empty = false;
    const now = new Date().toISOString();
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      const api = {
        "/api/auth/user": { id: "demo", firstName: "Demo" },
        "/api/user/role": { clientId: "firm" },
        "/api/onboarding": {
          onboarded: true,
          clients: [],
          firmName: "Example Office",
          profile: { onboarding: { weather: "never", markets: "no" } },
        },
        "/api/strategy/boards": [],
        "/api/morning-brief/firm": {
          generatedAt: now,
          clientId: "firm",
          clientName: "Example Office",
          industries: [],
          watchlistTopics: [],
          latest: { news: empty ? null : now, press: null },
          highRelevance: [],
          worthWatching: empty
            ? []
            : [
                {
                  id: "item",
                  title: "Sample hearing notice",
                  type: "news",
                  source: "Example",
                  url: "https://example.org",
                  publishedAt: now,
                  score: 51,
                  whyItMatters: "Monitor the agenda.",
                  whoToFocusOn: [],
                },
              ],
          scoringMetadata: {
            totalItemsConsidered: empty ? 0 : 1,
            highRelevanceCount: 0,
            worthWatchingCount: empty ? 0 : 1,
            ignoredCount: 0,
            windowUsedHours: 48,
          },
        },
        "/api/staffers/search": { staffers: [], total: 0 },
        "/api/staffers/stats": { totalStaffers: 0 },
      };
      return route.fulfill({ json: api[url.pathname] ?? [] });
    });
    const visit = (p) => page.goto("http://127.0.0.1:5189/" + p);
    await visit("dashboard");
    await page.getByText(/No high-priority items/).waitFor();
    await page.getByText("Sample hearing notice").first().waitFor();
    await page.screenshot({ path: "docs/trust/today.png" });
    empty = true;
    await page.reload();
    await page.getByText(/No records available to assess/).waitFor();
    await visit("staffers");
    await page
      .getByText(/Third-party staff records/)
      .first()
      .waitFor();
    assert(await page.getByTestId("tab-legistorm").isDisabled());
    await visit("strategy?view=power-grid");
    await page
      .getByText(/Third-party staff records/)
      .first()
      .waitFor();
    await visit("strategy");
    await page.locator("#strategy-objective").waitFor();
    console.log("PASS");
  } finally {
    await browser.close();
  }
})();
