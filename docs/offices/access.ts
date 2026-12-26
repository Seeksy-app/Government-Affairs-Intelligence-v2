import express from "express";
import assert from "node:assert/strict";
import { registerPublicOffices } from "../../server/public-offices";
import { once } from "node:events";
const app = express();
registerPublicOffices(
  app,
  (req, res, next) => (req.get("user") ? next() : res.sendStatus(401)),
  async (req) => req.get("firm") || null,
);
const server = app.listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  const read = (headers: Record<string, string>, q = "q=VA01") =>
    fetch("http://127.0.0.1:" + address.port + "/api/public-offices?" + q, {
      headers,
    });
  assert.equal((await read({})).status, 401);
  assert.equal((await read({ user: "user" }, "clientId=other")).status, 403);
  assert.equal(
    (await read({ user: "user", firm: "a" }, "page=-1")).status,
    400,
  );
  const a = await read({ user: "user", firm: "a" }),
    b = await read({ user: "other", firm: "b" }, "q=VA01&clientId=a");
  assert.equal(a.status, 200);
  const result = await a.json();
  assert.equal(result.total, 1);
  assert.deepEqual(result.rows, (await b.json()).rows);
  assert(!("clientId" in result.rows[0]));
  console.log("Access PASS");
} finally {
  server.close();
}
