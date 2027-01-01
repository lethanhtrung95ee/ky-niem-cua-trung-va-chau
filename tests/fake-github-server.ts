// Serves the fake GitHub over HTTP, for trying the real build in a browser: node tests/fake-github-server.ts
import { createServer } from "node:http";
import { FakeGitHub } from "./fake-github.ts";

const hub = new FakeGitHub();
hub.create("memories-2026", { empty: true });
hub.create("memories-2025");
hub.create("memories-2027");
hub.create("fitness-data");
let failBlobs = 0;

createServer(async (req, res) => {
  const cors = {
    "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, if-none-match, x-github-api-version",
    "access-control-allow-methods": "GET, POST, PUT, PATCH", "access-control-expose-headers": "etag, retry-after, x-ratelimit-remaining, x-ratelimit-reset",
  };
  if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
  if (req.url!.startsWith("/_fail/")) { failBlobs = Number(req.url!.slice(7)); return res.writeHead(200, cors).end("ok"); }
  if (req.url === "/_state") return res.writeHead(200, cors).end(JSON.stringify(Object.fromEntries([...hub.repos.keys()].map((n) => [n, { files: [...hub.files(n).keys()], history: hub.history(n) }]))));
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const text = Buffer.concat(chunks).toString();
  if (req.url!.endsWith("/git/blobs") && failBlobs > 0) { failBlobs--; return res.writeHead(502, cors).end("{}"); }
  const reply = hub.handle({ method: req.method!, path: req.url!, headers: req.headers as Record<string, string>, body: text ? JSON.parse(text) : undefined });
  if (reply === "offline") return res.destroy();
  res.writeHead(reply.status, { ...cors, ...reply.headers }).end(reply.raw ?? (reply.status === 304 ? undefined : JSON.stringify(reply.body ?? {})));
}).listen(8787, "127.0.0.1", () => console.log("fake GitHub on http://127.0.0.1:8787"));
