/* With Playwright installed and Vite on 127.0.0.1:5189, run node docs/byline/smoke.cjs. All API responses are synthetic. */
const { chromium } = require("playwright"),
  assert = require("assert");
(async () => {
  const browser = await chromium.launch();
  try {
    let firm = "one",
      fail = false;
    const page = await browser.newPage({
      viewport: { width: 1500, height: 1000 },
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => console.log(e.message.slice(0, 120)));
    const person = {
      id: "fixture",
      name: "Maya Reed",
      outlet: "Example Public Affairs",
      carriedBy: [],
      sections: ["Housing"],
      stories: [
        "Veterans housing plan advances after new scrutiny",
        "Budget debate puts priorities in focus",
        "Takeaways from public hearings",
      ].map((title, i) => ({
        title,
        date: "2026-03-1" + (4 - i),
        url: "https://example.org/" + i,
        outlet: "Example Public Affairs",
      })),
      total: 3,
      contact: { url: "https://example.org/contact", label: "Newsroom" },
    };
    await page.route("**/*", (route) => {
      let u = new URL(route.request().url());
      if (u.hostname !== "127.0.0.1") return route.abort();
      if (!u.pathname.startsWith("/api/")) return route.continue();
      const data = {
        "/api/auth/user": { id: firm, firstName: "Demo" },
        "/api/user/role": { clientId: firm, clientName: "Example Coalition" },
        "/api/onboarding": {
          firmName: "Example",
          onboarded: true,
          clients: [],
        },
        "/api/media/search": {
          people: firm === "one" ? [person] : [],
          outlets: [],
          stories: 3,
          days: 90,
          total: firm === "one" ? 1 : 0,
          newest: "2026-03-14",
        },
        "/api/government-press/releases": {
          releases: [
            "Housing program update",
            "Federal budget briefing",
            "Public hearings schedule",
          ].map((title, i) => ({
            title,
            url: "https://example.gov/" + i,
            publishedAt: "2026-03-10",
          })),
        },
      };
      return route.fulfill({
        json: data[u.pathname] || [],
        status: fail && u.pathname.includes("releases") ? 503 : 200,
      });
    });
    try {
      await page.goto("http://127.0.0.1:5189/media");
      page.setDefaultTimeout(3500);
      const test = (id) => page.getByTestId(id);
      const shot = async (name) => {
        await page.waitForTimeout(400);
        await page.screenshot({
          path: "docs/landmarks/" + name + ".png",
          animations: "disabled",
        });
      };
      const choose = async (name, show = false) => {
        await test("button-user-menu").click();
        await page.getByRole("menuitem", { name: "Appearance" }).click();
        await page.getByRole("radio", { name, exact: true }).check();
        if (show) await shot("appearance");
        await page.getByText("Save appearance").click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
      };
      await page.getByRole("button", { name: /View profile/ }).click();
      await page.locator(".by-graph").waitFor();
      const sidebar = page.locator("nav[aria-label=Main]");
      assert.equal(await sidebar.getByTestId("nav-practice").count(), 0);
      assert.equal(await sidebar.getByText("Workspace", { exact: true }).count(), 1);
      await shot("desktop");
      await page
        .locator("nav[aria-label=Main]")
        .screenshot({ path: "docs/landmarks/sidebar.png" });
      for (const width of [1500, 1024, 768, 390]) {
        await page.setViewportSize({ width, height: 900 });
        assert(
          await page
            .getByLabel("GovernmentAffairs.io home")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        assert(
          await page
            .locator("header.ga-ui")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
      }
      await page.setViewportSize({ width: 1500, height: 1000 });
      await page.keyboard.press("Meta+k");
      await test("input-global-search").waitFor();
      await page.waitForTimeout(350);
      await page.keyboard.press("Escape");
      await choose("White House", true);
      await page.reload();
      await page.locator('[data-landmark="White House"]').waitFor();
      await page.locator("html").evaluate((el) => el.classList.add("dark"));
      await shot("dark");
      await test("nav-section-people").click();
      await test("nav-media").waitFor();
      await test("nav-media").click();
      await page.setViewportSize({ width: 390, height: 750 });
      await shot("mobile");
      await test("button-sidebar-toggle").click();
      await page.waitForTimeout(350);
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.waitForTimeout(300);
      await choose("None");
      assert.equal(await page.locator("[data-landmark]").count(), 0);
      await page.setViewportSize({ width: 1024, height: 430 });
      for (const name of [
        "Lincoln Memorial",
        "Washington Monument",
        "Willard Hotel",
      ]) {
        await choose(name);
        await page
          .locator('[data-landmark="' + name + '"]')
          .scrollIntoViewIfNeeded();
      }
      await test("button-global-search").click();
      await test("input-global-search").waitFor();
      await page.waitForTimeout(350);
      await page.keyboard.press("Escape");
      firm = "two";
      await page.reload();
      await page.locator('[data-landmark="Capitol"]').waitFor();
      console.log("PASS");
    } catch (e) {
      console.log((await page.locator("body").innerText()).slice(0, 450));
      throw e;
    }
  } finally {
    await browser.close();
  }
})();
