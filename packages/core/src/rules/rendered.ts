import type { RawFinding, Rule, RuleContext, RuleOutcome } from "../engine/types.ts";
import { attr, scanHtml, type HtmlElement } from "../parsers/html.ts";
import { excerpt } from "../redact.ts";
import { privateRoutes, publicRoutes } from "../verify/target.ts";
import type { HttpResponse } from "../verify/http.ts";

export const NO_TARGET =
  "Rendered check: needs a running app. Run `stackseal audit --url http://localhost:3000` (local only unless --allow-remote).";

function withTarget(ctx: RuleContext): RuleOutcome | undefined {
  return ctx.target ? undefined : { skipped: NO_TARGET };
}

function unreachable(res: HttpResponse): RuleOutcome {
  return { unavailable: `Could not fetch ${res.url}: ${res.error ?? `HTTP ${res.status}`}` };
}

const publicSite: Rule["applies"] = (ctx) =>
  ctx.config.routes.publicSite || "routes.publicSite is false";

export const responseHeaders: Rule = {
  id: "SEC007",
  version: 1,
  title: "Responses send security headers",
  category: "security",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "rendered",
  description:
    "Fetches the target's root URL (no cookies, redirects not followed) and checks the headers actually served: Content-Security-Policy, X-Content-Type-Options, frame protection (CSP frame-ancestors or X-Frame-Options), Referrer-Policy, Permissions-Policy, Strict-Transport-Security on HTTPS, and X-Powered-By disclosure. A local dev server may differ from production; verify the deployed URL with --allow-remote.",
  remediation:
    "Set the headers in the framework config, middleware/proxy or the host (see SEC006). Roll out CSP in report-only mode first.",
  applies: () => true,
  async check(ctx) {
    const pending = withTarget(ctx);
    if (pending) return pending;
    const res = await ctx.target!.http.get("/");
    if (res.status === 0) return unreachable(res);
    const h = res.headers;
    const out: RawFinding[] = [];
    const add = (
      message: string,
      severity: RawFinding["severity"],
      key: string,
      confidence: RawFinding["confidence"] = "confirmed",
    ): void => {
      out.push({
        message,
        severity,
        key,
        confidence,
        evidence: `GET ${new URL(res.url).pathname} → ${res.status}`,
      });
    };
    const csp = h["content-security-policy"];
    if (!csp) {
      if (h["content-security-policy-report-only"])
        add("CSP is only in report-only mode", "low", "csp-ro", "potential");
      else add("No Content-Security-Policy header", "medium", "csp");
    }
    if ((h["x-content-type-options"] ?? "").toLowerCase() !== "nosniff")
      add("X-Content-Type-Options: nosniff is missing", "low", "nosniff");
    if (!h["x-frame-options"] && !/frame-ancestors/i.test(csp ?? ""))
      add("No clickjacking protection (CSP frame-ancestors or X-Frame-Options)", "medium", "frame");
    if (!h["referrer-policy"]) add("No Referrer-Policy header", "low", "referrer");
    if (!h["permissions-policy"])
      add("No Permissions-Policy header", "low", "permissions", "potential");
    if (ctx.target!.origin.protocol === "https:" && !h["strict-transport-security"])
      add("No Strict-Transport-Security header on HTTPS", "medium", "hsts");
    if (h["x-powered-by"])
      add(
        `X-Powered-By discloses the stack (${excerpt(h["x-powered-by"], 40)})`,
        "low",
        "powered-by",
      );
    return { findings: out, metrics: { status: res.status } };
  },
};

interface Page {
  route: string;
  res: HttpResponse;
  els: HtmlElement[];
}

async function fetchPages(ctx: RuleContext, routes: string[]): Promise<Page[]> {
  return Promise.all(
    routes.map(async (route) => {
      const res = await ctx.target!.http.get(route);
      const isHtml =
        (res.headers["content-type"] ?? "").includes("html") ||
        /^\s*<!doctype html|<html/i.test(res.body);
      return { route, res, els: isHtml ? scanHtml(res.body) : [] };
    }),
  );
}

function meta(els: HtmlElement[], key: "name" | "property", value: string): string | undefined {
  const el = els.find((e) => e.tag === "meta" && attr(e, key)?.toLowerCase() === value);
  return el ? (attr(el, "content") ?? "").trim() : undefined;
}

function noindex(page: Page): boolean {
  return (
    /noindex/i.test(page.res.headers["x-robots-tag"] ?? "") ||
    /noindex/i.test(meta(page.els, "name", "robots") ?? "")
  );
}

export const renderedMetadata: Rule = {
  id: "SEO006",
  version: 1,
  title: "Rendered public pages have complete metadata",
  category: "seo",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "rendered",
  description:
    "Fetches public routes (verify.routes, or statically discovered routes without dynamic segments, or /) as an anonymous client and checks the server-rendered HTML: HTTP 200, non-empty unique <title>, meta description, absolute canonical URL, <html lang>, not noindex, one <h1>, og:title. Content injected later by client-side JavaScript is not seen: that is what crawlers without JS see.",
  remediation:
    "Render metadata on the server (framework metadata APIs) and prerender or SSR public routes. Keep one canonical origin and one <h1> per page.",
  applies: publicSite,
  async check(ctx) {
    const pending = withTarget(ctx);
    if (pending) return pending;
    const pages = await fetchPages(ctx, publicRoutes(ctx));
    if (pages.every((p) => p.res.status === 0)) return unreachable(pages[0]!.res);
    const out: RawFinding[] = [];
    const titles = new Map<string, string[]>();
    for (const p of pages) {
      const add = (
        message: string,
        severity: RawFinding["severity"],
        key: string,
        confidence: RawFinding["confidence"] = "confirmed",
      ): void => {
        out.push({
          message: `${p.route}: ${message}`,
          severity,
          confidence,
          key: `${p.route}|${key}`,
          evidence: `GET ${p.route} → ${p.res.status || p.res.error}`,
        });
      };
      if (p.res.status === 0) {
        add(`could not be fetched (${p.res.error ?? "error"})`, "medium", "fetch", "potential");
        continue;
      }
      if (p.res.status >= 300 && p.res.status < 400) {
        add(
          `redirects (${p.res.status}) to ${p.res.location ?? "?"}`,
          "low",
          "redirect",
          "potential",
        );
        continue;
      }
      if (p.res.status !== 200) {
        add(`returned HTTP ${p.res.status}`, "medium", "status");
        continue;
      }
      if (p.els.length === 0) {
        add("did not return HTML", "medium", "html", "potential");
        continue;
      }
      const title = p.els.find((e) => e.tag === "title")?.text.trim() ?? "";
      if (!title) add("no <title> in server-rendered HTML", "medium", "title");
      else titles.set(title, [...(titles.get(title) ?? []), p.route]);
      if (!meta(p.els, "name", "description"))
        add("no meta description in server-rendered HTML", "medium", "description");
      const canonical = p.els.find(
        (e) => e.tag === "link" && attr(e, "rel")?.toLowerCase() === "canonical",
      );
      const href = canonical ? attr(canonical, "href") : undefined;
      if (!href) add("no canonical link", "low", "canonical", "potential");
      else if (!/^https?:\/\//.test(href))
        add(`canonical is not absolute (${excerpt(href, 80)})`, "low", "canonical-abs");
      const html = p.els.find((e) => e.tag === "html");
      if (!html || !attr(html, "lang")?.trim())
        add("<html> has no lang attribute", "medium", "lang");
      if (noindex(p)) add("public route is marked noindex", "medium", "noindex");
      const h1 = p.els.filter((e) => e.tag === "h1").length;
      if (h1 !== 1) add(`has ${h1} <h1> elements (expected 1)`, "low", "h1", "potential");
      if (!meta(p.els, "property", "og:title"))
        add("no og:title for link previews", "low", "og", "potential");
    }
    for (const [title, routes] of titles) {
      if (routes.length > 1)
        out.push({
          message: `Rendered title "${excerpt(title, 80)}" is shared by ${routes.join(", ")}`,
          severity: "medium",
          confidence: "potential",
          key: `dup|${title}`,
        });
    }
    return { findings: out, metrics: { routesChecked: pages.length } };
  },
};

export const renderedPrivateRoutes: Rule = {
  id: "SEO007",
  version: 1,
  title: "Private routes are protected for anonymous visitors",
  category: "seo",
  severity: "medium",
  confidence: "potential",
  evidenceKind: "rendered",
  description:
    "Requests each static private route (from routes.private) without cookies. 401, 403 or a redirect means it is protected. A 200 response must at least be noindex (X-Robots-Tag or meta robots); a 200 without noindex is reported. A 200 with noindex still means content may be served to anyone, so confirm server-side authorization manually.",
  remediation:
    "Enforce authentication and authorization on the server for the route and its data, and add noindex to private layouts.",
  applies: (ctx) => ctx.config.routes.private.length > 0 || "No routes.private configured",
  async check(ctx) {
    const pending = withTarget(ctx);
    if (pending) return pending;
    const routes = privateRoutes(ctx);
    if (routes.length === 0)
      return {
        skipped:
          "routes.private has only wildcard globs and no matching static routes were discovered",
      };
    const pages = await fetchPages(ctx, routes);
    const out: RawFinding[] = [];
    for (const p of pages) {
      const s = p.res.status;
      if (s === 0) {
        out.push({
          message: `${p.route}: could not be fetched (${p.res.error ?? "error"})`,
          key: `${p.route}|fetch`,
        });
        continue;
      }
      if (s === 401 || s === 403 || (s >= 300 && s < 400) || s === 404) continue;
      if (s === 200 && !noindex(p)) {
        out.push({
          message: `${p.route}: served HTTP 200 to an anonymous request without noindex. Check that it requires authentication server-side.`,
          key: `${p.route}|open`,
          evidence: `GET ${p.route} → 200`,
        });
      }
    }
    return { findings: out, metrics: { routesChecked: pages.length } };
  },
};

export const structuredData: Rule = {
  id: "SEO008",
  version: 1,
  title: "Structured data is well-formed",
  category: "seo",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "rendered",
  description:
    'Parses every <script type="application/ld+json"> on the rendered public routes: it must be valid JSON with a schema.org @context and an @type (or @graph). It does not validate against Google rich-result requirements; use the Rich Results Test for that.',
  remediation:
    "Generate JSON-LD with JSON.stringify from real page data. Never invent reviews, ratings or business details.",
  applies: publicSite,
  async check(ctx) {
    const pending = withTarget(ctx);
    if (pending) return pending;
    const pages = await fetchPages(ctx, publicRoutes(ctx));
    const out: RawFinding[] = [];
    let blocks = 0;
    for (const p of pages) {
      for (const el of p.els) {
        if (el.tag !== "script" || attr(el, "type")?.toLowerCase() !== "application/ld+json")
          continue;
        blocks++;
        let data: unknown;
        try {
          data = JSON.parse(el.text);
        } catch (e) {
          out.push({
            message: `${p.route}: JSON-LD is not valid JSON (${excerpt((e as Error).message, 80)})`,
            key: `${p.route}|json|${blocks}`,
          });
          continue;
        }
        const items = Array.isArray(data) ? data : [data];
        for (const item of items as Record<string, unknown>[]) {
          if (!item || typeof item !== "object") continue;
          if (!/schema\.org/.test(String(item["@context"] ?? "")))
            out.push({
              message: `${p.route}: JSON-LD has no schema.org @context`,
              key: `${p.route}|ctx|${blocks}`,
            });
          if (!item["@type"] && !item["@graph"])
            out.push({
              message: `${p.route}: JSON-LD has no @type or @graph`,
              key: `${p.route}|type|${blocks}`,
            });
        }
      }
    }
    return {
      findings: out,
      metrics: { jsonLdBlocks: blocks },
      ...(blocks === 0 ? { note: "No JSON-LD found on checked routes (optional)" } : {}),
    };
  },
};
