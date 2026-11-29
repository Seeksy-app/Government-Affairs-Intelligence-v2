import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
if (!process.argv[2]) { console.error("Usage: node script/icons-3d/server.mjs <output folder>"); process.exit(1); }
const outDir = process.argv[2];
fs.mkdirSync(outDir, { recursive: true });
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (req.method === "POST" && u.pathname === "/save") {
    const name = (u.searchParams.get("name") || "").replace(/[^a-z0-9-]/g, "");
    let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
      const b64 = body.replace(/^data:image\/webp;base64,/, "");
      if (!name || b64 === body) { res.writeHead(400); return res.end("bad"); }
      fs.writeFileSync(path.join(outDir, name + ".webp"), Buffer.from(b64, "base64"));
      res.writeHead(200); res.end("ok");
    });
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html" }); res.end(fs.readFileSync(path.join(here, "index.html")));
}).listen(5178, "127.0.0.1", () => console.log("export server on 5178"));
