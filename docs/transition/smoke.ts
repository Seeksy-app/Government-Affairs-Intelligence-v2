import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { publicDirectory } from "../../server/services/office-directory";
let down = false;
const calls: string[] = [];
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(18000);
    page.on("pageerror", (e) => console.error(e.message.slice(0, 150)));
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      calls.push(url.pathname);
      if (url.pathname === "/api/public-offices") {
        if (down) return route.fulfill({ status: 503, json: {} });
        return route.fulfill({
          json: await publicDirectory(
            url.searchParams.get("q") || "",
            url.searchParams.get("chamber") || "",
            Number(url.searchParams.get("page")),
          ),
        });
      }
      const api = {
        "/api/staffers/stats": { totalStaffers: 0 },
        "/api/staffers/search": { staffers: [], total: 0 },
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
    const test = (id: string) => page.getByTestId(id);
    await test("nav-section-people").click();
    await test("nav-network").click();
    await page.getByText(/of \d+ offices/).waitFor();
    await page.getByRole("tab", { name: "120th preview" }).click();
    const seats = page.getByRole("list", { name: "Transition seats" });
    assert.equal(await seats.locator("li").count(), 541);
    assert.equal(
      await seats.locator('a[href^="tel:"],a[href^="mailto:"]').count(),
      0,
    );
    for (const [group, count] of [
      ["House", 435],
      ["Nonvoting", 6],
      ["Continuing", 65],
      ["Pending", 25],
      ["State results", 10],
    ] as const) {
      await page.getByLabel("Seat group").selectOption(group);
      assert.equal(await seats.locator("li").count(), count);
    }
    await page.screenshot({ path: "docs/transition/results.png" });
    await page.getByLabel("Seat group").selectOption("All");
    await page.getByLabel("Find a transition seat").fill("DC00");
    await page.getByText("Robert White, Jr.").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("html").evaluate((el) => el.classList.add("dark"));
    await page.screenshot({ path: "docs/transition/delegate.png" });
    await page.getByRole("tab", { name: "Official offices" }).click();
    await page
      .getByText(/House Clerk/)
      .first()
      .waitFor();
    console.log("PASS");
  } finally {
    await browser.close();
  }
})();
