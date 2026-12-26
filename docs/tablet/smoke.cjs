const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width, height] of [
      [820, 1180],
      [1180, 820],
      [1440, 960],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: width < 1400,
        isMobile: width < 1400,
      });
      page.setDefaultTimeout(5000);
      page.on("pageerror", (e) => console.error(e.message.slice(0, 150)));
      const empty = false;
      const now = new Date().toISOString();
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.hostname !== "127.0.0.1") return route.abort();
        if (!url.pathname.startsWith("/api/")) return route.continue();
        const api = {
          "/api/cards": Array.from({ length: 42 }, (_, id) => ({
            id: String(id),
            title: "Example " + id,
            status: "draft",
            content: { know: "Example summary", talkingPoints: [] },
            replies: [],
          })),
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
        const brief = api["/api/morning-brief/firm"];
        brief.worthWatching = Array.from({ length: 28 }, (_, i) => ({
          ...brief.worthWatching[0],
          id: String(i),
          title: "Sample hearing notice " + i,
        }));
        return route.fulfill({ json: api[url.pathname] ?? [] });
      });
      const visit = (p) => page.goto("http://127.0.0.1:5189/" + p);
      const cdp = await page.context().newCDPSession(page);
      const swipe = async (direction) => {
        const x = Math.round(width * 0.65),
          y = Math.round(height * 0.52);
        if (width >= 1400) {
          await page.mouse.move(x, y);
          await page.mouse.wheel(0, direction * 520);
        } else {
          const send = (type, y) =>
            cdp.send("Input.dispatchTouchEvent", {
              type,
              touchPoints: type === "touchEnd" ? [] : [{ x, y }],
            });
          await send("touchStart", y + direction * 200);
          for (let i = 1; i <= 12; i++) {
            await send("touchMove", y + direction * (200 - i * 33));
            await page.waitForTimeout(20);
          }
          await send("touchEnd");
        }
        await page.waitForTimeout(400);
      };
      await visit("dashboard");
      const main = page.locator("main");
      const top = () => main.evaluate((m) => m.scrollTop);
      for (const key of ["cards", "dashboard", "strategy"]) {
        await page.getByTestId("nav-" + key).click();
        await page
          .getByTestId(
            {
              cards: "card-row-0",
              dashboard: "brief-summary",
              strategy: "map-start",
            }[key],
          )
          .waitFor();
        assert.equal(await top(), 0);
        if (key === "dashboard")
          await page.getByText("View all 28", { exact: true }).click();
        if (key === "strategy")
          await page.getByText("See an example map", { exact: true }).click();
        await main.evaluate((m) => (m.scrollTop = 0));
        const max = await main.evaluate((m) => m.scrollHeight - m.clientHeight);
        assert(max > 500);
        await swipe(1);
        assert((await top()) > 100);
        const fold = await main.evaluate((m) => m.clientHeight);
        for (let i = 0; i < 4 && (await top()) < fold; i++) {
          const before = await top();
          await swipe(1);
          assert((await top()) > before);
        }
        assert((await top()) >= fold);
        assert.equal(await page.getByTestId("nav-"+key).getAttribute("aria-current"), "page");
        await main.evaluate((m) => (m.scrollTop = m.scrollHeight));
        await swipe(1);
        assert.equal(await page.evaluate(() => window.scrollY), 0);
        assert(Math.abs((await top()) - max) < 3);
        await swipe(-1);
        assert((await top()) < max - 100);
        console.log(width, key, max, "pass");
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
