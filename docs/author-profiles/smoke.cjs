// Playwright with local Vite. All API data is synthetic. No external page requests.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    page.setDefaultTimeout(5000);
    const profiles = require("../../client/src/lib/publisher-authors.json");
    const people = [
      { name: "Ryan Mancini", outlet: "hill" },
      ...profiles,
      { name: "Ryan Mancini", outlet: "task" },
      { name: "Ryan Mancini Jr.", outlet: "hill" },
    ].map(({ name, outlet }) => ({
      id: outlet + ":" + name.toLowerCase(),
      name,
      outletKey: outlet,
      outlet: outlet === "hill" ? "The Hill" : "Task & Purpose",
      sections: [],
      stories: [],
      role: null,
      carriedBy: [],
      total: 0,
      contact: { url: "https://example.org/", label: "Newsroom" },
    }));
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== "127.0.0.1") return route.abort();
      if (!u.pathname.startsWith("/api/")) return route.continue();
      return route.fulfill({
        json:
          {
            "/api/auth/user": { id: "demo" },
            "/api/user/role": { clientId: "demo" },
            "/api/onboarding": { onboarded: true, clients: [] },
            "/api/media/search": {
              people,
              outlets: [],
              total: people.length,
              days: 90,
              stories: 0,
            },
          }[u.pathname] || [],
      });
    });
    await page.goto("http://127.0.0.1:5189/media");
    const cards = page.getByTestId("media-person");
    await cards.first().waitFor();
    for (const [i, p] of people.entries()) {
      const a = cards.nth(i).locator('a[href*="/author"]');
      if (i > profiles.length) {
        assert.equal(await a.count(), 0);
        continue;
      }
      const url =
        i === 0
          ? "https://thehill.com/author/ryan-mancini/"
          : profiles[i - 1].url;
      assert.equal(await a.getAttribute("href"), url);
      if (i > 1) continue;
      await cards
        .nth(i)
        .getByRole("button", { name: /View profile/ })
        .click();
      const top = page.locator(".by-top");
      assert.equal(
        await top.locator('a[href*="/author"]').getAttribute("href"),
        url,
      );
      assert.match(
        await top.innerText(),
        i === 0 ? /not independently verified/ : /Masthead checked/,
      );
      await top.screenshot({
        path: "docs/author-profiles/" + (i ? "masthead" : "hill") + ".png",
      });
      await page.setViewportSize({ width: 390, height: 820 });
      await page.locator("html").evaluate((el) => el.classList.add("dark"));
      assert(await top.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
      await page.goBack();
      await cards.first().waitFor();
    }
    console.log("PASS");
  } finally {
    await browser.close();
  }
})();
