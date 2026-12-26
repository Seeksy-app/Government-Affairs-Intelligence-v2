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
    let fresh = true;
    const objective = "What public hearings cover veterans housing?";
    const url1 = "https://www.congress.gov/event/fixture";
    const node = (id, title, status = "reference") => ({
      id,
      title,
      status,
      summary: "Test fixture",
      subtitle: "Preview",
      records:
        status === "found"
          ? [
              {
                title: "Fixture hearing on housing",
                source: "Congress.gov",
                date: "2026-01-01",
                dateLabel: "Scheduled",
                url: url1,
              },
            ]
          : [],
    });
    const calls = [];

    const now = new Date().toISOString();
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      calls.push(route.request().method() + " " + url.pathname);
      const api = {
        "/api/strategy/map": {
          objective,
          intent: "information",
          topic: "veterans housing",
          checkedAt: now,
          workspace: { name: "Example Office", firmClientId: null },
          start: node("start", "Question"),
          goal: node("goal", "Brief"),
          limits: ["Preview with synthetic records"],
          routes: ["A", "B"].map((id) => ({
            id,
            name: id === "A" ? "Check hearings" : "Check releases",
            linkLabel: "Review",
            nodes: [
              node(id + "1", "Committee", id === "A" ? "found" : "unavailable"),
              node(id + "2", "Calendar"),
            ],
            uncertainty: "Confirm scheduling.",
            nextAction: "Verify the hearing date.",
          })),
        },
        "/api/auth/user": { id: "demo", firstName: "Demo" },
        "/api/user/role": { clientId: "firm" },
        "/api/onboarding": {
          needsOnboarding: fresh,
          onboarded: !fresh,
          clients: [],
          firmName: "Example Office",
          profile: { onboarding: { weather: "never", markets: "no" } },
        },
        "/api/strategy/boards": [],
      };
      return route.fulfill({ json: api[url.pathname] ?? [] });
    });
    const visit = (p) => page.goto("http://127.0.0.1:5189/" + p);
    await visit("dashboard");
    const open = page.getByText("Open Strategy Map", { exact: true });
    await open.waitFor();
    assert(!calls.includes("GET /api/morning-brief/firm"));
    await page.screenshot({ path: "docs/activation/start.png" });
    await open.click();
    const input = page.locator("#strategy-objective");
    await input.fill(objective);
    await input.press("Enter");
    const draft = page.getByText("Review links in a new brief");
    await draft.waitFor();
    await page.screenshot({ path: "docs/activation/map.png" });
    await input.fill(objective + " Today");
    await draft.waitFor({ state: "hidden" });
    await page.getByTestId("button-show-old").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("html").evaluate((el) => el.classList.add("dark"));
    await draft.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "docs/activation/mobile.png" });
    await draft.click();
    await page
      .locator("input")
      .evaluateAll((els) => els.map((el) => el.value))
      .then((vals) =>
        assert(vals.includes("https://www.congress.gov/event/fixture")),
      );
    assert(!page.url().includes("veterans"));
    assert(!calls.includes("POST /api/briefs"));
    console.log("Passed");
  } finally {
    await browser.close();
  }
})();
