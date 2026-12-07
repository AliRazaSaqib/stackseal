import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { mkdir, readFile, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { StackSealConfig } from "@stackseal/contracts";
import { analyze } from "../src/engine/run.ts";
import { audit } from "../src/audit.ts";
import { ruleById } from "../src/rules/index.ts";
import { HttpClient, parseTarget } from "../src/verify/http.ts";
import { loadBrowserDeps } from "../src/verify/browser.ts";
import { addDecision, buildDna, loadDecisions } from "../src/dna.ts";
import { median } from "../src/verify/lighthouse.ts";
import { makeProject, NEXT_PKG, REACT_PKG } from "./helpers.ts";

const page = (body: string, head = "") =>
  `<!doctype html><html lang="en"><head>${head}</head><body>${body}</body></html>`;
const GOOD_HEAD = `<title>Home</title><meta name="description" content="d"><link rel="canonical" href="https://example.org/"><meta property="og:title" content="Home"><script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"x"}</script>`;
const SECURE = {
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=()",
};

let server: Server;
let base: string;

beforeAll(async () => {
  server = createServer((req, res) => {
    const send = (status: number, html: string, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers });
      res.end(html);
    };
    switch (req.url) {
      case "/":
        return send(200, page("<h1>Home</h1><img src='/a.png' alt='A'>", GOOD_HEAD), SECURE);
      case "/blog":
        return send(
          200,
          `<html><head><title>Home</title><script type="application/ld+json">{ bad json</script></head><body><h1>a</h1><h1>b</h1><img src="/x.png"></body></html>`,
          { "x-powered-by": "Express" },
        );
      case "/dashboard":
        return send(200, page("<h1>Private data</h1>", "<title>Dash</title>"));
      case "/admin":
        return send(302, "", { location: "/login" });
      case "/settings":
        return send(
          200,
          page("<h1>s</h1>", `<title>S</title><meta name="robots" content="noindex">`),
        );
      default:
        return send(404, page("<h1>Not found</h1>", "<title>404</title>"));
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

async function rendered(id: string, config: object = {}, browser = false) {
  const root = await makeProject({
    "package.json": NEXT_PKG,
    "app/page.tsx": "",
    "app/blog/page.tsx": "",
    "app/dashboard/page.tsx": "",
  });
  const origin = parseTarget(base, false);
  const { results } = await analyze({
    root,
    config: StackSealConfig.parse(config),
    rules: [ruleById(id)!],
    target: { origin, http: new HttpClient(origin), browser, lighthouse: false, lighthouseRuns: 1 },
  });
  return results[0]!;
}

describe("target URL safety", () => {
  it("accepts loopback and rejects remote, credentials and odd schemes", () => {
    expect(parseTarget("http://localhost:3000/some/path?q=1", false).toString()).toBe(
      "http://localhost:3000/",
    );
    expect(() => parseTarget("https://example.com", false)).toThrow(/--allow-remote/);
    expect(parseTarget("https://example.com", true).hostname).toBe("example.com");
    expect(() => parseTarget("http://u:p@localhost", false)).toThrow(/credentials/);
    expect(() => parseTarget("file:///etc/passwd", true)).toThrow(/http or https/);
    expect(() => parseTarget("not a url", false)).toThrow(/valid URL/);
  });
  it("records redirects instead of following them", async () => {
    const http = new HttpClient(parseTarget(base, false));
    const r = await http.get("/admin");
    expect(r.status).toBe(302);
    expect(r.location).toBe(`${base}/login`);
  });
});

describe("rendered rules", () => {
  it("are skipped, not passed, without --url", async () => {
    const root = await makeProject({ "package.json": NEXT_PKG });
    const { results } = await analyze({
      root,
      config: StackSealConfig.parse({}),
      rules: [ruleById("SEC007")!, ruleById("SEO006")!],
    });
    expect(results.map((r) => r.status)).toEqual(["skipped", "skipped"]);
  });

  it("SEC007 passes on secure headers", async () => {
    const r = await rendered("SEC007");
    expect(r.status).toBe("passed");
  });

  it("SEO006 checks each public route's server-rendered head", async () => {
    const r = await rendered("SEO006", { routes: { private: ["/dashboard"] } });
    const msgs = r.findings.map((f) => f.message);
    expect(msgs).toContain("/blog: no meta description in server-rendered HTML");
    expect(msgs).toContain("/blog: <html> has no lang attribute");
    expect(msgs).toContain("/blog: has 2 <h1> elements (expected 1)");
    expect(msgs.some((m) => m.startsWith('Rendered title "Home" is shared by /, /blog'))).toBe(
      true,
    );
    expect(msgs.some((m) => m.startsWith("/:"))).toBe(false);
    expect(msgs.some((m) => m.includes("/dashboard"))).toBe(false);
    expect(r.metrics?.routesChecked).toBe(2);
  });

  it("SEO007 distinguishes protected, noindex and open private routes", async () => {
    const r = await rendered("SEO007", {
      routes: { private: ["/dashboard", "/admin", "/settings"] },
    });
    expect(r.findings.map((f) => f.message)).toEqual([
      "/dashboard: served HTTP 200 to an anonymous request without noindex. Check that it requires authentication server-side.",
    ]);
  });

  it("SEO008 reports malformed JSON-LD", async () => {
    const r = await rendered("SEO008");
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]?.message).toMatch(/^\/blog: JSON-LD is not valid JSON/);
    expect(r.metrics?.jsonLdBlocks).toBe(2);
  });

  it("is unavailable when the server is down", async () => {
    const origin = parseTarget("http://127.0.0.1:9", false);
    const root = await makeProject({ "package.json": NEXT_PKG });
    const { results } = await analyze({
      root,
      config: StackSealConfig.parse({}),
      rules: [ruleById("SEC007")!],
      target: {
        origin,
        http: new HttpClient(origin, 2000),
        browser: false,
        lighthouse: false,
        lighthouseRuns: 1,
      },
    });
    expect(results[0]?.status).toBe("unavailable");
  });

  it("ACC004 and PRF001 are opt-in even with --url", async () => {
    expect((await rendered("ACC004")).reason).toMatch(/--browser/);
    expect((await rendered("PRF001")).reason).toMatch(/--lighthouse/);
  });
});

const deps = await loadBrowserDeps();
let chromiumOk = false;
if (!("missing" in deps)) {
  try {
    const b = await deps.chromium.launch({ headless: true });
    await b.close();
    chromiumOk = true;
  } catch {
    chromiumOk = false;
  }
}

describe.skipIf(!chromiumOk)(
  "ACC004 in a real browser (skipped when Chromium is not installed)",
  () => {
    it("finds the missing alt and lang on /blog but not on /", async () => {
      const r = await rendered("ACC004", {}, true);
      const ids = r.findings.map((f) => f.message);
      expect(ids.some((m) => m.startsWith("/blog:") && m.includes("image-alt"))).toBe(true);
      expect(ids.some((m) => m.startsWith("/blog:") && m.includes("html-has-lang"))).toBe(true);
      expect(ids.some((m) => m.startsWith("/:"))).toBe(false);
    }, 60_000);
  },
);

describe("PRF002 bundle budget", () => {
  it("is unavailable without build output", async () => {
    const r = await analyze({
      root: await makeProject({ "package.json": REACT_PKG }),
      config: StackSealConfig.parse({}),
      rules: [ruleById("PRF002")!],
    });
    expect(r.results[0]?.status).toBe("unavailable");
  });
  it("measures gzip sizes against budgets", async () => {
    const big = Array.from({ length: 40_000 }, (_, i) => `var v${i}=${(i * 7919) % 1000003};`).join(
      "\n",
    );
    const root = await makeProject({
      "package.json": REACT_PKG,
      "dist/assets/index.js": big,
      "dist/assets/small.js": "console.log(1)",
    });
    const r = (
      await analyze({
        root,
        config: StackSealConfig.parse({ budgets: { maxChunkKb: 50 } }),
        rules: [ruleById("PRF002")!],
      })
    ).results[0]!;
    expect(r.status).toBe("failed");
    expect(r.findings[0]?.location?.file).toBe("dist/assets/index.js");
    expect(r.metrics?.files).toBe(2);
    expect(Number(r.metrics?.largestChunkGzipKb)).toBeGreaterThan(50);
  });
  it("measures what each page loads up front and ignores lazy chunks", async () => {
    const big = Array.from({ length: 40_000 }, (_, i) => `var v${i}=${(i * 7919) % 1000003};`).join(
      "\n",
    );
    const root = await makeProject({
      "package.json": JSON.stringify({ dependencies: { next: "16" } }),
      "out/index.html": `<script src="/_next/static/chunks/main.js"></script>`,
      "out/heavy.html": `<script src="/_next/static/chunks/main.js"></script><link rel="modulepreload" href="/_next/static/chunks/big.js"><script src="https://cdn.example/x.js"></script>`,
      "out/docs/a.html": `<script src="../../escape.js"></script>`,
      "out/_next/static/chunks/main.js": "console.log(1)",
      "out/_next/static/chunks/big.js": big,
      "out/_next/static/chunks/lazy.js": big + big,
      "escape.js": big,
    });
    const run = async (budgets: object) =>
      (
        await analyze({
          root,
          config: StackSealConfig.parse({ budgets }),
          rules: [ruleById("PRF002")!],
        })
      ).results[0]!;
    const r = await run({ pageJsKb: 50, maxChunkKb: 50 });
    expect(r.metrics?.source).toBe("Next.js static export (out/)");
    expect(r.metrics?.pagesMeasured).toBe(2);
    expect(r.metrics?.heaviestPage).toBe("out/heavy.html");
    expect(r.findings.map((f) => f.location?.file).sort()).toEqual([
      "out/_next/static/chunks/big.js",
      "out/heavy.html",
    ]);
    // The lazy chunk is the biggest file but is not loaded up front, so it is a measurement only.
    expect(r.metrics?.largestChunk).toBe("out/_next/static/chunks/lazy.js");
    expect(Number(r.metrics?.largestInitialChunkGzipKb)).toBeLessThan(
      Number(r.metrics?.largestChunkGzipKb),
    );
    expect((await run({ pageJsKb: 5000, maxChunkKb: 5000 })).status).toBe("passed");
  });
});

describe("audit cache", () => {
  it("hits when nothing changed and invalidates on file and config changes", async () => {
    const root = await makeProject({
      "package.json": REACT_PKG,
      "a.tsx": `export const A = () => <img src="a.png" />;`,
    });
    const config = StackSealConfig.parse({});
    const first = await audit({ root, config, cache: true });
    expect(first.scope.cache?.hit).toBe(false);
    const second = await audit({ root, config, cache: true });
    expect(second.scope.cache?.hit).toBe(true);
    expect(second.results.length).toBe(first.results.length);
    await writeFile(path.join(root, "a.tsx"), `export const A = () => <img src="a.png" alt="" />;`);
    const future = new Date(Date.now() + 5000);
    await utimes(path.join(root, "a.tsx"), future, future);
    const third = await audit({ root, config, cache: true });
    expect(third.scope.cache?.hit).toBe(false);
    expect(third.results.find((r) => r.ruleId === "ACC001")?.status).toBe("passed");
    expect(
      (await audit({ root, config: StackSealConfig.parse({ profile: "mvp" }), cache: true })).scope
        .cache?.hit,
    ).toBe(false);
  });
  it("ignores a tampered cache file", async () => {
    const root = await makeProject({ "package.json": REACT_PKG });
    const config = StackSealConfig.parse({});
    const first = await audit({ root, config, cache: true });
    const file = path.join(root, ".stackseal/cache/audit.json");
    const raw = JSON.parse(await readFile(file, "utf8")) as {
      key: string;
      report: { schemaVersion: number };
    };
    raw.report.schemaVersion = 42;
    await writeFile(file, JSON.stringify(raw));
    expect((await audit({ root, config, cache: true })).scope.cache?.hit).toBe(false);
    expect(first.scope.cache?.key).toBe(raw.key);
  });
});

describe("DNA and decisions", () => {
  it("appends decisions, supersedes without deleting, and separates facts from policy", async () => {
    const root = await makeProject({ "package.json": NEXT_PKG, "app/page.tsx": "" });
    const today = "2026-12-07";
    const d1 = await addDecision(root, {
      title: "Use Auth.js for sessions",
      decision: "Auth.js with database sessions",
      today,
    });
    const d2 = await addDecision(root, {
      title: "Use Clerk",
      decision: "Move to Clerk",
      supersedes: d1.id,
      owner: "web",
      today,
    });
    expect([d1.id, d2.id]).toEqual(["D-001", "D-002"]);
    const log = await loadDecisions(root);
    expect(log.decisions.map((d) => d.status)).toEqual(["superseded", "accepted"]);
    const dna = await buildDna(
      root,
      StackSealConfig.parse({ routes: { private: ["/app/**"] } }),
      "stackseal.config.json",
    );
    expect(dna.detected.primaryFramework).toBe("nextjs");
    expect(dna.approved.privateRoutes).toEqual(["/app/**"]);
    expect(dna.approved.decisions).toHaveLength(2);
  });
  it("rejects a malformed decisions file instead of trusting it", async () => {
    const root = await makeProject({
      ".stackseal/decisions.json": JSON.stringify({
        schemaVersion: 1,
        decisions: [{ id: "X", title: "t" }],
      }),
    });
    await expect(loadDecisions(root)).rejects.toThrow(/schema/);
    await mkdir(path.join(root, "x"), { recursive: true });
  });
});

describe("lighthouse helpers", () => {
  it("computes medians", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});
