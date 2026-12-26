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
    let actor = "demo",
      changed = false,
      foreign = false;
    const writes = [];
    const now = new Date().toISOString();
    const project = {
      id: "project",
      clientId: "firm",
      name: "Example public records",
      createdAt: now,
      updatedAt: now,
      status: "active",
    };
    function doc(id, sourceUrl, type = "url") {
      return {
        id,
        matterId: "project",
        clientId: foreign ? "other" : "firm",
        title: "Fixture " + id,
        sourceUrl,
        type,
        createdAt: now,
      };
    }
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      if (route.request().method() !== "GET") writes.push(url.pathname);
      const api = {
        "/api/matters": [project],
        "/api/matters/project": project,
        "/api/matters/project/documents": [
          doc("private", "https://example.gov/doc?secret=x"),
          doc("reference", "https://example.gov/media", "media_reference"),
          doc("deceptive", "https://agency.gov.example.com"),
          doc("old", "https://example.gov/record"),
          ...(changed
            ? [
                doc("new", "https://example.gov/notice"),
                doc("duplicate", "https://example.gov/record"),
              ]
            : [doc("removed", null)]),
        ],
        "/api/auth/user": { id: actor, firstName: "Demo" },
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
    await visit("matters");
    await page.getByTestId("link-matter-project").click();
    await page.getByText("Mark current list reviewed").click();
    await page.getByText(/0 added · 0 removed/).waitFor();
    changed = true;
    await page.getByText("Check project").click();
    await page.getByText(/2 added · 1 removed/).waitFor();
    await page.getByText(/Prepare a brief · 2 eligible/).click();
    assert.equal(await page.locator("details input").count(), 2);
    await page.getByRole("checkbox", { name: /Fixture new/ }).check();
    await page.screenshot({ path: "docs/project-review/desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator("html").evaluate((el) => el.classList.add("dark"));
    const review = page.getByText(/Review selected links/);
    await review.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "docs/project-review/mobile.png" });
    await review.click();
    await page.waitForURL("**/briefs/new?*");
    assert.deepEqual(
      [...new URL(page.url()).searchParams],
      [["url0", "https://example.gov/notice"]],
    );
    await page.locator('input[value="https://example.gov/notice"]').waitFor();
    await visit("matters/project");
    await page.getByText(/2 added · 1 removed/).waitFor();
    actor = "different";
    await page.reload();
    await page.getByText(/Mark the current documents/).waitFor();
    foreign = true;
    await page.reload();
    await page.getByText(/couldn.t load the documents/).waitFor();
    assert.equal(await page.getByTestId("doc-item-old").count(), 0);
    assert.equal(
      await page.getByText("Project review", { exact: true }).count(),
      0,
    );
    assert.deepEqual(writes, []);
    console.log("PASS");
  } finally {
    await browser.close();
  }
})();
