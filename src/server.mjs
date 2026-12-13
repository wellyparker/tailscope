import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { researchToken } from "./agent.mjs";

const port = process.env.PORT || 8787;
const page = await readFile(new URL("../public/index.html", import.meta.url), "utf8");

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/research") {
    try {
      const report = await researchToken(url.searchParams.get("mint") || "");
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(report));
    } catch (e) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(page);
}).listen(port, () => console.log(`TailScope on http://localhost:${port}`));
