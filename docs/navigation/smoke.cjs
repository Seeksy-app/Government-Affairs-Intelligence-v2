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
      };
      return route.fulfill({ json: api[url.pathname] ?? [] });
    });
    const visit = (p) => page.goto("http://127.0.0.1:5189/" + p);
    await visit("strategy");
    const nav = (id) => page.getByTestId("nav-" + id);
    await page.locator("#strategy-objective").waitFor();
    assert.equal(await nav("strategy").getAttribute("href"), "/strategy");
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
      if (width === 390)
        await page.locator("html").evaluate((el) => el.classList.add("dark"));
      for (const [section, links] of Object.entries({
        bills: ["states", "bill-mapping"],
        explore: ["predictions", "ai-affairs"],
        briefings: ["briefs", "cards", "new-brief"],
      })) {
        const button = nav("section-" + section);
        await button.press("Enter");
        for (const id of links) await nav(id).waitFor();
        if (section === "briefings") {
          await page.waitForTimeout(300);
          await page.screenshot({
            path: "docs/navigation/menu-" + width + ".png",
          });
        }
        await page.keyboard.press("Escape");
        await nav(links[0]).waitFor({ state: "hidden" });
      }
    }
    await nav("section-briefings").click();
    await nav("new-brief").click();
    await page.waitForURL("**/briefs/new");
    await nav("strategy").click();
    await page.locator("#strategy-objective").waitFor();
    console.log("Passed");
  } finally {
    await browser.close();
  }
})();
