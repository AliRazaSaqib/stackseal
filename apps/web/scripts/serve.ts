// Serves the static export (out/) on 127.0.0.1 with the SAME headers as vercel.json,
// so rendered checks (stackseal audit --url) see what production would send.
// Usage: pnpm --filter @stackseal/web start [-- --port 4400]
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../out/", import.meta.url));
const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
// HSTS and upgrade-insecure-requests are meaningless (and harmful) on plain-http localhost.
const headers = vercel.headers
  .flatMap((h) => h.headers)
  .filter((h) => h.key !== "Strict-Transport-Security")
  .map((h) =>
    h.key === "Content-Security-Policy"
      ? { ...h, value: h.value.replace(/;\s*upgrade-insecure-requests/, "") }
      : h,
  );

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
};

function resolve(urlPath: string): string | undefined {
  const clean = path
    .normalize(decodeURIComponent(urlPath.split("?")[0] ?? "/"))
    .replace(/^(\.\.[/\\])+/, "");
  const base = path.join(root, clean);
  if (!base.startsWith(root)) return undefined;
  for (const candidate of [base, `${base}.html`, path.join(base, "index.html")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return undefined;
}

const portArg = process.argv.indexOf("--port");
const port = portArg >= 0 ? Number(process.argv[portArg + 1]) : 4400;

createServer((req, res) => {
  for (const h of headers) res.setHeader(h.key, h.value);
  const file = resolve(req.url ?? "/");
  const status = file ? 200 : 404;
  const target = file ?? path.join(root, "404.html");
  const type =
    path.basename(target) === "opengraph-image" ? "image/png" : TYPES[path.extname(target)];
  res.writeHead(status, { "Content-Type": type ?? "application/octet-stream" });
  if (req.method === "HEAD") return res.end();
  createReadStream(target).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`serving out/ on http://127.0.0.1:${port}`));
