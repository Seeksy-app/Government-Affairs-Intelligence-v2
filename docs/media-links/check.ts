import { portraitRoster } from "../../server/services/media-directory";
import { approvedPortrait } from "../../client/src/lib/portrait-match";
// Run via check.sh against its private temporary PostgreSQL cluster only.
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { db } from "../../server/db";
import { saveMediaReference as save } from "../../server/services/media-reference";
async function main() {
  assert(process.env.DATABASE_URL?.includes("ga-test-"));
  await db.execute(
    sql.raw(`
 create table matters(id text primary key,client_id text,status text);
 create table research_documents(id text default gen_random_uuid(),matter_id text,client_id text,source_url text,title text,type text,summary text,extracted_content text,created_at timestamp, original_filename text);
 create table news_articles(client_id text, title text,summary text,source text,author text,url text,published_at timestamp);
 insert into matters values ('a','one','active'),('b','two','active'),('c','one','archived');
 insert into news_articles values ('one','Example headline','Never copy','The Hill','Maya Reed','https://thehill.com/policy/example/?utm_source=test#top',now());
 `),
  );
  const roster = await portraitRoster("one");
  assert.equal(roster.filter((p) => approvedPortrait(p)).length, 19);
  assert(roster.some((p) => p.name === "Maya Reed"));
  assert(!(await portraitRoster("two")).some((p) => p.name === "Maya Reed"));
  await assert.rejects(portraitRoster(""));
  const body = {
    personId: "hill:maya reed",
    url: "https://thehill.com/policy/example/?utm_source=test#top",
  };
  assert.equal((await save(null, "a", body)).status, 403);
  assert.equal((await save("two", "a", body)).status, 404);
  assert.equal((await save("two", "b", body)).status, 404);
  assert.equal((await save("one", "c", body)).status, 404);
  assert.equal(
    (await save("one", "a", { ...body, clientId: "two" })).status,
    400,
  );
  assert.equal(
    (await save("one", "a", { ...body, url: "https://thehill.com/unknown" }))
      .status,
    404,
  );
  const results = await Promise.all(
    Array.from({ length: 4 }, () => save("one", "a", body)),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 200, 201]);
  const { rows } = await db.execute(
    sql.raw("select * from research_documents"),
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source_url, "https://thehill.com/policy/example/");
  assert.equal(rows[0].extracted_content, null);
  assert.equal(rows[0].title, "Example headline");
  assert.match(
    String(rows[0].summary),
    /^Maya Reed · The Hill · \d{4}-\d{2}-\d{2}$/,
  );
  console.log("PASS");
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
