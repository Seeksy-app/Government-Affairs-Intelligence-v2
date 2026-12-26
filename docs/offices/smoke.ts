import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { publicDirectory } from "../../server/services/office-directory";
let down = false,
  partial = false;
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
        if (partial) {
          const data = await publicDirectory("", "House", 0);
          data.sources = data.sources.filter((s) => s.chamber !== "Senate");
          if (url.searchParams.get("chamber") === "Senate") {
            data.total = 0;
            data.rows = [];
          }
          return route.fulfill({ json: data });
        }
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
    await page
      .getByText(/House Clerk/)
      .first()
      .waitFor();
    await page.screenshot({ path: "docs/offices/members.png" });
    await page.getByLabel("Member, state or district").fill("VA01");
    await page.getByText("Search offices").click();
    await page.getByText(/Search: VA01/).waitFor();
    await page.getByText(/House office · VA01/).waitFor();
    await test("nav-section-people").click();
    await test("nav-staffers").click();
    await page.getByText(/Find staff through/).waitFor();
    await page.getByLabel("Chamber", { exact: true }).selectOption("Senate");
    await page
      .getByText(/Senate office ·/)
      .first()
      .waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("html").evaluate((el) => el.classList.add("dark"));
    await page.screenshot({ path: "docs/offices/staff.png" });
    assert(await test("tab-legistorm").isDisabled());
    await test("tab-mine").click();
    assert(!calls.some((p) => p.includes("legistorm")));
    partial = true;
    await page.reload();
    await page.getByText(/Partial coverage/).waitFor();
    await page.getByLabel("Chamber", { exact: true }).selectOption("Senate");
    await page.getByText(/Office listings unavailable/).waitFor();
    down = true;
    await page.reload();
    await page.getByText(/Office listings unavailable/).waitFor();
    console.log("PASS");
  } finally {
    await browser.close();
  }
})();
