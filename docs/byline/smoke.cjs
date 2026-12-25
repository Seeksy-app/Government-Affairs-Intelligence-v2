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
    const photos = require("../../client/src/lib/editorial.json");
    for (const a of photos) {
      assert(/^https:\/\/commons.wikimedia.org\/wiki\/File:/.test(a.url));
      assert(
        a.author && /^(Public domain|CC0|CC BY(-SA)? [234].0)$/.test(a.license),
      );
      assert(require("fs").existsSync("client/public" + a.src));
    }
    const host = {
      id: "anchor",
      name: "Margaret Brennan",
      outlet: "CBS News",
      outletKey: "cbs",
      onAir: true,
      role: {
        title: "Moderator",
        program: "Face the Nation",
        url: "https://www.cbsnews.com/team/margaret-brennan/",
      },
      stories: [],
      sections: [],
      carriedBy: [],
      total: 0,
      contact: {
        label: "Official page",
        url: "https://www.cbsnews.com/team/margaret-brennan/",
      },
    };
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
        "/api/auth/user": { id: "test", firstName: "Demo" },
        "/api/user/role": { clientId: firm },
        "/api/onboarding": {
          firmName: "Example",
          onboarded: true,
          clients: [],
        },
        "/api/media/search": {
          people: firm === "one" ? [person, host] : [],
          outlets: [],
          stories: 3,
          days: 90,
          total: firm === "one" ? 2 : 0,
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
      const search = page.getByLabel("Search the Media Directory");
      await search.fill("housing");
      await search.press("Enter");
      await page.waitForTimeout(300);
      const open = page.getByRole("button", { name: /View profile for Maya/ });
      const anchor = page.getByRole("button", {
        name: /View profile for Margaret/,
      });
      for (const [label, width] of [
        ["desktop", 1500],
        ["mobile", 390],
        ["dark", 1300],
      ]) {
        await page.setViewportSize({ width, height: 1000 });
        await page
          .locator("html")
          .evaluate((e, d) => e.classList.toggle("dark", d), label === "dark");
        await anchor.scrollIntoViewIfNeeded();
        await page
          .locator('[data-person="anchor"] img')
          .evaluate((e) => e.decode());
        await page
          .locator('[data-person="fixture"] img')
          .first()
          .evaluate((e) => e.decode());
        assert(
          await page
            .locator("body")
            .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        );
        await page
          .locator('[data-person="fixture"]')
          .locator("..")
          .screenshot({ path: "/tmp/directory-" + label + ".png" });
        await anchor.click();
        await page.locator(".by-monogram img").evaluate((e) => e.decode());
        await page
          .locator(".by-top")
          .screenshot({ path: "/tmp/anchor-" + label + ".png" });
        await page.goBack();
      }
      await page.locator("html").evaluate((e) => e.classList.remove("dark"));
      await page.route("**/editorial/1.jpg", (r) => r.abort());
      await anchor.click();
      await page.locator(".by-monogram").waitFor();
      await page.locator(".by-monogram img").waitFor({ state: "detached" });
      assert.equal(await page.locator(".by-monogram").innerText(), "MB");
      await page.goBack();
      await open.focus();
      await page.keyboard.press("Enter");
      await page.locator(".by-graph").waitFor();
      assert.equal(await page.locator(".by-record").count(), 3);
      await page.locator(".byline h1").click();
      await page
        .locator(".by-stories img")
        .first()
        .evaluate((e) => e.decode());
      assert.equal(
        await page.locator(".by-actions a").getAttribute("href"),
        person.contact.url,
      );
      assert(await page.getByText("Save to research").isDisabled());
      for (let [label, width] of [
        ["desktop", 1500],
        ["mobile", 390],
        ["dark", 1300],
      ]) {
        await page.setViewportSize({ width, height: 1000 });
        if (label === "dark")
          await page.locator("html").evaluate((el) => el.classList.add("dark"));
        await page.waitForTimeout(450);
        console.log(label, await page.locator(".byline").boundingBox());
        assert(
          await page
            .locator(".byline")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        await page.locator(".byline").screenshot({
          path: "/tmp/byline-" + label + ".png",
          animations: "disabled",
        });
      }
      await page.getByRole("button", { name: "Budget", exact: true }).click();
      assert.equal(await page.locator(".by-record").count(), 1);
      await page.goBack();
      await open.waitFor();
      assert.equal(await search.inputValue(), "housing");
      fail = true;
      await page.reload();
      await open.click();
      await page.getByText("Retry", { exact: true }).first().waitFor();
      fail = false;
      await page.getByText("Retry", { exact: true }).first().click();
      await page.locator(".by-graph").waitFor();
      person.stories = [];
      await page.reload();
      await page.getByText(/No dated bylines/).waitFor();
      firm = "two";
      await page.reload();
      await page.getByText(/no longer in/).waitFor();
      assert(!(await page.locator("body").innerText()).includes("Maya"));
      console.log("PASS");
    } catch (e) {
      console.log((await page.locator("body").innerText()).slice(0, 450));
      throw e;
    }
  } finally {
    await browser.close();
  }
})();
