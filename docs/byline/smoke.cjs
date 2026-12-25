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
      assert(
        [
          "commons.wikimedia.org",
          "www.flickr.com",
          "www.dvidshub.net",
        ].includes(new URL(a.url).hostname) &&
          new URL(a.url).protocol === "https:",
      );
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
    const additions = photos
      .filter((a) =>
        ["Geoff Bennett", "Quil Lawrence", "Terry Gerton"].includes(a.name),
      )
      .map((a) => ({
        ...host,
        id: a.outlet + ":" + a.name.toLowerCase(),
        name: a.name,
        outletKey: a.outlet,
        outlet: { pbs: "PBS News", npr: "NPR", fnn: "Federal News Network" }[
          a.outlet
        ],
        role: { title: "Broadcaster", url: a.official },
        contact: { label: "Official page", url: a.official },
      }));
    assert.equal(additions.length, 3);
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
    let removed = false,
      attempts = 0;
    const requests = [];
    await page.route("**/*", (route) => {
      let u = new URL(route.request().url());
      if (u.hostname !== "127.0.0.1") return route.abort();
      if (!u.pathname.startsWith("/api/")) return route.continue();
      if (u.pathname === "/api/matters/project/documents/media-reference") {
        requests.push(route.request().postDataJSON());
        attempts++;
        return route.fulfill({
          status: attempts === 1 ? 503 : attempts === 2 ? 201 : 200,
          json: { duplicate: attempts > 2 },
        });
      }
      if (
        u.pathname === "/api/documents/example" &&
        route.request().method() === "DELETE"
      ) {
        removed = true;
        return route.fulfill({ status: 204 });
      }
      const data = {
        "/api/matters/project": {
          id: "project",
          name: "Example project",
          status: "active",
        },
        "/api/matters/project/documents": removed
          ? []
          : [
              {
                id: "example",
                type: "media_reference",
                title: person.stories[1]?.title,
                summary: "Maya Reed · Example Public Affairs · 2026-03-13",
                sourceUrl: person.stories[1]?.url,
              },
            ],
        "/api/matters": [
          { id: "project", name: "Example project", status: "active" },
          { id: "closed", name: "Closed", status: "archived" },
        ],
        "/api/auth/user": { id: "test", firstName: "Demo" },
        "/api/user/role": { clientId: firm },
        "/api/onboarding": {
          firmName: "Example",
          onboarded: true,
          clients: [],
        },
        "/api/media/search": {
          people: firm === "one" ? [person, host, ...additions] : [],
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
      for (const p of additions) {
        const card = page.locator('[data-person="' + p.id + '"]');
        const img = card.locator("img");
        await card.scrollIntoViewIfNeeded();
        await img.evaluate((e) => e.decode());
        assert.equal(
          await img.getAttribute("src"),
          photos.find((a) => a.name === p.name).src,
        );
        await card.getByRole("button", { name: /View profile/ }).click();
        await page.locator(".by-monogram img").evaluate((e) => e.decode());
        await page.getByText("Photo credits", { exact: true }).click();
        assert(
          (await page.locator(".byline details").innerText()).includes(
            photos.find((a) => a.name === p.name).author,
          ),
        );
        await page
          .locator(".byline")
          .screenshot({ path: "docs/portrait-review/" + p.outlet + ".png" });
        await page.goBack();
      }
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
      const launch = page.getByRole("button", { name: "Save to research" });
      const dialog = page.getByRole("dialog");
      const submit = dialog.getByRole("button", { name: "Save reference" });
      for (const width of [1500, 390]) {
        await page.setViewportSize({ width, height: 850 });
        await page
          .locator("html")
          .evaluate(
            (e, dark) => e.classList.toggle("dark", dark),
            width === 390,
          );
        await launch.click();
        await dialog.getByRole("combobox").waitFor();
        assert(await submit.isDisabled());
        assert.equal(await dialog.locator("option").count(), 2);
        await dialog.getByRole("radio").nth(1).check();
        await dialog.getByRole("combobox").selectOption("project");
        assert(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        await dialog.screenshot({
          path: "docs/media-links/" + width + ".png",
          animations: "disabled",
        });
        await submit.click();
        if (width === 1500) {
          await dialog.getByRole("alert").waitFor();
          await submit.click();
        }
        await dialog
          .getByText(width === 1500 ? /Reference saved/ : /Already in/)
          .waitFor();
        assert.equal(
          await dialog.getByText("Open project").getAttribute("href"),
          "/matters/project",
        );
        if (width === 390) {
          await dialog.getByText("Open project").click();
          const doc = page.getByTestId("doc-item-example");
          await doc.getByText(/Reference only/).waitFor({ timeout: 4500 });
          await doc.getByText(/Maya Reed/).waitFor();
          assert.equal(
            await doc.getByRole("link").getAttribute("href"),
            person.stories[1].url,
          );
          await page.getByTestId("button-delete-doc-example").click();
          await page.getByTestId("button-confirm-delete-doc").click();
          await doc.waitFor({ state: "detached", timeout: 3000 });
          await page.goBack();
          await page.locator(".by-graph").waitFor({ timeout: 4000 });
        } else await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
      }
      assert.equal(requests.length, 3);
      for (const r of requests)
        assert.deepEqual(r, {
          personId: person.id,
          url: person.stories[1].url,
        });
      await page.locator("html").evaluate((e) => e.classList.remove("dark"));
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
