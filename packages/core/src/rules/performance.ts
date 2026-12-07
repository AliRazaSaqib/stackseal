import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import fg from "fast-glob";
import type { RawFinding, Rule } from "../engine/types.ts";
import { attr, scanHtml } from "../parsers/html.ts";

/**
 * Client build output by framework, in order of preference. StackSeal never builds:
 * it reads what the user's last build left behind. `html` lists pages whose
 * <script>/<link rel=modulepreload> tags tell us what loads up front; `servedFrom`
 * is the folder that "/" maps to.
 */
interface BuildOutput {
  label: string;
  js: string;
  html: string[];
  /** Directory that "/" maps to, and an optional URL prefix that maps to another dir. */
  servedFrom: string;
  rewrite?: { urlPrefix: string; dir: string };
}

const BUILD_OUTPUTS: BuildOutput[] = [
  {
    label: "Next.js static export (out/)",
    js: "out/_next/static/**/*.js",
    html: ["out/**/*.html"],
    servedFrom: "out",
  },
  {
    label: "Nuxt (.output/public)",
    js: ".output/public/**/*.js",
    html: [".output/public/**/*.html"],
    servedFrom: ".output/public",
  },
  {
    label: "dist/ (Vite, Angular)",
    js: "dist/**/*.js",
    html: ["dist/**/*.html"],
    servedFrom: "dist",
  },
  {
    label: "build/ (Create React App)",
    js: "build/static/js/**/*.js",
    html: ["build/**/*.html"],
    servedFrom: "build",
  },
  {
    label: "Next.js (.next)",
    js: ".next/static/**/*.js",
    html: [".next/server/app/**/*.html", ".next/server/pages/**/*.html"],
    servedFrom: ".next",
    rewrite: { urlPrefix: "/_next/", dir: ".next/" },
  },
];

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_PAGES = 200;
const MAX_PAGE_FINDINGS = 10;

const kb1 = (n: number): number => Math.round(n * 10) / 10;

/** Resolves a script URL from a page to a project-relative file, or undefined for remote/unknown. */
function resolveScript(src: string, htmlFile: string, out: BuildOutput): string | undefined {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) return undefined;
  const clean = src.split(/[?#]/)[0] ?? "";
  if (!clean.endsWith(".js") && !clean.endsWith(".mjs")) return undefined;
  let file: string;
  if (out.rewrite && clean.startsWith(out.rewrite.urlPrefix))
    file = path.posix.normalize(out.rewrite.dir + clean.slice(out.rewrite.urlPrefix.length));
  else if (clean.startsWith("/")) file = path.posix.normalize(`${out.servedFrom}${clean}`);
  else file = path.posix.normalize(path.posix.join(path.posix.dirname(htmlFile), clean));
  // Only files inside the build output count: a page cannot point the check elsewhere.
  return file.startsWith(`${out.servedFrom}/`) ? file : undefined;
}

export const bundleBudget: Rule = {
  id: "PRF002",
  version: 2,
  title: "Client JavaScript stays within budget",
  category: "performance",
  severity: "medium",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Measures gzip sizes of client JavaScript in existing build output (out/, .output/public, dist/, build/, .next). When the output contains HTML pages, it measures what each page loads up front (<script src> and modulepreload) against budgets.pageJsKb (default 300) and the largest of those chunks against budgets.maxChunkKb (default 250); lazily loaded chunks are reported as measurements only. Without HTML pages it falls back to the largest emitted chunk and the total (budgets.totalJsKb, default 1000). StackSeal never runs the build, so numbers are only as fresh as the last build.",
  remediation:
    "Split routes and heavy widgets with dynamic import, load optional features on interaction, drop unused dependencies, prefer server rendering for static content, and check your framework's bundle analyser.",
  applies: (ctx) => ctx.profile.primaryFramework !== undefined || "No supported framework detected",
  async check(ctx) {
    const glob = (patterns: string | string[], extra: string[] = []) =>
      fg(patterns, {
        cwd: ctx.root,
        onlyFiles: true,
        followSymbolicLinks: false,
        deep: 16,
        ignore: ["**/node_modules/**", "**/*.map", ...extra],
      });
    let output: BuildOutput | undefined;
    let jsFiles: string[] = [];
    for (const o of BUILD_OUTPUTS) {
      jsFiles = await glob(o.js, ["**/server/**"]);
      if (jsFiles.length > 0) {
        output = o;
        break;
      }
    }
    if (!output)
      return {
        unavailable:
          "No build output found. Build the project yourself, then re-run (StackSeal does not run builds).",
      };

    const sizes = new Map<string, number>();
    let newest = 0;
    const gzipKb = async (rel: string): Promise<number | undefined> => {
      if (sizes.has(rel)) return sizes.get(rel);
      const abs = path.join(ctx.root, rel);
      const inside = path.relative(ctx.root, abs);
      if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) return undefined;
      try {
        const st = await lstat(abs);
        if (!st.isFile() || st.size > MAX_BYTES) return undefined;
        newest = Math.max(newest, st.mtimeMs);
        const kb = gzipSync(await readFile(abs)).byteLength / 1024;
        sizes.set(rel, kb);
        return kb;
      } catch {
        return undefined;
      }
    };

    let total = 0;
    let largest = { file: "", kb: 0 };
    for (const f of jsFiles) {
      const kb = (await gzipKb(f)) ?? 0;
      total += kb;
      if (kb > largest.kb) largest = { file: f, kb };
    }
    const { maxChunkKb, totalJsKb, pageJsKb } = ctx.config.budgets;
    const findings: RawFinding[] = [];
    const metrics: Record<string, number | string> = {
      source: output.label,
      files: jsFiles.length,
      totalGzipKb: kb1(total),
      largestChunkGzipKb: kb1(largest.kb),
      largestChunk: largest.file,
    };

    const htmlFiles = (await glob(output.html)).sort().slice(0, MAX_PAGES);
    const pages: { file: string; kb: number; scripts: number }[] = [];
    const initial = new Set<string>();
    for (const page of htmlFiles) {
      const text = await readFile(path.join(ctx.root, page), "utf8").catch(() => "");
      const srcs = new Set<string>();
      for (const el of scanHtml(text)) {
        const rel = (attr(el, "rel") ?? "").toLowerCase();
        const src =
          el.tag === "script"
            ? attr(el, "src")
            : el.tag === "link" &&
                (rel === "modulepreload" || (rel === "preload" && attr(el, "as") === "script"))
              ? attr(el, "href")
              : undefined;
        const file = src ? resolveScript(src, page, output) : undefined;
        if (file) srcs.add(file);
      }
      let kb = 0;
      let counted = 0;
      for (const s of srcs) {
        const size = await gzipKb(s);
        if (size === undefined) continue;
        kb += size;
        counted++;
        initial.add(s);
      }
      if (counted > 0) pages.push({ file: page, kb, scripts: counted });
    }

    if (pages.length > 0) {
      pages.sort((a, b) => b.kb - a.kb || a.file.localeCompare(b.file));
      const heaviest = pages[0]!;
      let largestInitial = { file: "", kb: 0 };
      for (const f of initial) {
        const kb = sizes.get(f) ?? 0;
        if (kb > largestInitial.kb) largestInitial = { file: f, kb };
      }
      Object.assign(metrics, {
        pagesMeasured: pages.length,
        heaviestPage: heaviest.file,
        heaviestPageJsGzipKb: kb1(heaviest.kb),
        medianPageJsGzipKb: kb1(pages[Math.floor(pages.length / 2)]!.kb),
        largestInitialChunkGzipKb: kb1(largestInitial.kb),
      });
      const over = pages.filter((p) => p.kb > pageJsKb);
      for (const p of over.slice(0, MAX_PAGE_FINDINGS))
        findings.push({
          message: `Page loads ${p.kb.toFixed(1)} KiB gzip of JavaScript up front (${p.scripts} scripts; budget ${pageJsKb})`,
          file: p.file,
          key: `page:${p.file}`,
        });
      if (over.length > MAX_PAGE_FINDINGS)
        findings.push({
          message: `${over.length - MAX_PAGE_FINDINGS} more page(s) exceed the ${pageJsKb} KiB budget`,
          key: "page:more",
        });
      if (largestInitial.kb > maxChunkKb)
        findings.push({
          message: `Largest up-front chunk is ${largestInitial.kb.toFixed(1)} KiB gzip (budget ${maxChunkKb})`,
          file: largestInitial.file,
          key: "chunk",
        });
    } else {
      if (largest.kb > maxChunkKb)
        findings.push({
          message: `Largest chunk is ${largest.kb.toFixed(1)} KiB gzip (budget ${maxChunkKb})`,
          file: largest.file,
          key: "chunk",
        });
      if (total > totalJsKb)
        findings.push({
          message: `Client JavaScript totals ${total.toFixed(1)} KiB gzip (budget ${totalJsKb})`,
          confidence: "potential",
          key: "total",
        });
    }
    metrics.buildTime = newest ? new Date(newest).toISOString() : "unknown";
    return {
      findings,
      metrics,
      note:
        pages.length > 0
          ? `Measured ${pages.length} page(s) from existing ${output.label}; lazily loaded chunks are not counted against page budgets. Rebuild for current numbers.`
          : `Measured from existing ${output.label} (no HTML pages found, so all emitted JS is counted). Rebuild for current numbers.`,
    };
  },
};
