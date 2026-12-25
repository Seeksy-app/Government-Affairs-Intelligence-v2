import { execFile } from "node:child_process";
import { promisify } from "node:util";
// Run manually after checking publisher access terms. No user queries or tenant records.
import { load } from "cheerio";
import { writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";

const masthead = "https://taskandpurpose.com/about-task-purpose/";
const allowed = /^https:\/\/taskandpurpose\.com\/authors\/[a-z0-9-]+\/$/;
const clean = (s: string) => s.trim().replace(/\s+/g, " ");

async function read(url: string) {
  if (url !== masthead && !allowed.test(url))
    throw Error("Unexpected publisher URL");
  const { stdout } = await promisify(execFile)(
    "curl",
    [
      "-q",
      "-fsS",
      "--max-time",
      "15",
      "--proto",
      "=https",
      "--max-filesize",
      "3000000",
      "-A",
      "GovernmentAffairsDirectory/1.0",
      "-w",
      "\n%{http_code}",
      url,
    ],
    { maxBuffer: 3100000 },
  );
  if (!stdout.endsWith("\n200")) throw Error("Unexpected response");
  const $ = load(stdout.slice(0, -4));
  if ($('link[rel="canonical"]').attr("href") !== url)
    throw Error("Canonical URL mismatch");
  return $;
}

async function discover() {
  const index = await read(masthead);
  const entries = new Map<string, string>();
  index("a[href]").each((_, a) => {
    const url = index(a).attr("href")!;
    if (!allowed.test(url)) return;
    const name = clean(index(a).text());
    if (!/^[\p{L} .’'-]{3,80}$/u.test(name) || !name.includes(" "))
      throw Error("Review author name");
    if (entries.has(name) && entries.get(name) !== url)
      throw Error("Ambiguous author");
    entries.set(name, url);
  });
  if (!entries.size || entries.size > 20) throw Error("Review masthead layout");
  const results = [];
  for (const [name, url] of entries) {
    await pause(1200);
    const $ = await read(url);
    const heading = $("h1");
    if (heading.length !== 1 || clean(heading.text()) !== name)
      throw Error("Author mismatch: " + url);
    const title = clean(heading.next("p").text());
    const photoListed =
      heading.parent().siblings("img.author-page-avatar[src]").length === 1;
    results.push({
      name,
      outlet: "task",
      url,
      source: masthead,
      checked: new Date().toISOString().slice(0, 10),
      title: /^[\p{L} ,&–-]{2,65}$/u.test(title) ? title : null,
      photoListed,
    });
  }
  // Only replace the review file after every check passes. Never store bios or photo URLs.
  await writeFile(
    "client/src/lib/publisher-authors.json",
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(
    results.length,
    "profiles,",
    results.filter((p) => p.photoListed).length,
    "named photo candidates",
  );
}
discover().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
