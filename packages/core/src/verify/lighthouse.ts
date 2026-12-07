import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

export interface LighthouseSample {
  formFactor: "mobile" | "desktop";
  score: number;
  lcpMs: number;
  cls: number;
  tbtMs: number;
  fcpMs: number;
  lighthouseVersion: string;
  userAgent: string;
}

type LighthouseFn = (
  url: string,
  flags: Record<string, unknown>,
  config?: unknown,
) => Promise<{ lhr: LhrLike } | undefined>;
interface LhrLike {
  lighthouseVersion: string;
  environment: { hostUserAgent: string };
  categories: { performance: { score: number | null } };
  audits: Record<string, { numericValue?: number }>;
}

export async function loadLighthouse(): Promise<
  | {
      lighthouse: LighthouseFn;
      launch: (o: object) => Promise<{ port: number; kill: () => void }>;
      desktop: unknown;
    }
  | { missing: string }
> {
  try {
    const lh = (await import("lighthouse")) as unknown as { default: LighthouseFn };
    // chrome-launcher is Lighthouse's dependency: resolve it from there (pnpm keeps it private).
    const fromLighthouse = createRequire(import.meta.resolve("lighthouse")).resolve(
      "chrome-launcher",
    );
    const cl = (await import(pathToFileURL(fromLighthouse).href)) as {
      launch: (o: object) => Promise<{ port: number; kill: () => void }>;
    };
    const desktop = (
      (await import("lighthouse/core/config/desktop-config.js")) as { default: unknown }
    ).default;
    return { lighthouse: lh.default, launch: cl.launch, desktop };
  } catch {
    return {
      missing:
        "lighthouse is not installed next to StackSeal (npm i -D lighthouse; it needs Node >= 22.19 and a local Chrome)",
    };
  }
}

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

/** Runs Lighthouse `runs` times per form factor against one URL with Lighthouse's default throttling. */
export async function runLighthouse(
  url: string,
  runs: number,
): Promise<LighthouseSample[] | { missing: string }> {
  const deps = await loadLighthouse();
  if ("missing" in deps) return deps;
  const samples: LighthouseSample[] = [];
  for (const formFactor of ["mobile", "desktop"] as const) {
    for (let i = 0; i < runs; i++) {
      const chrome = await deps.launch({
        chromeFlags: ["--headless=new", "--no-first-run", "--disable-extensions"],
      });
      try {
        const result = await deps.lighthouse(
          url,
          { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance"] },
          formFactor === "desktop" ? deps.desktop : undefined,
        );
        if (!result) continue;
        const a = result.lhr.audits;
        samples.push({
          formFactor,
          score: Math.round((result.lhr.categories.performance.score ?? 0) * 100),
          lcpMs: Math.round(a["largest-contentful-paint"]?.numericValue ?? 0),
          cls: Math.round((a["cumulative-layout-shift"]?.numericValue ?? 0) * 1000) / 1000,
          tbtMs: Math.round(a["total-blocking-time"]?.numericValue ?? 0),
          fcpMs: Math.round(a["first-contentful-paint"]?.numericValue ?? 0),
          lighthouseVersion: result.lhr.lighthouseVersion,
          userAgent: result.lhr.environment.hostUserAgent,
        });
      } finally {
        chrome.kill();
      }
    }
  }
  return samples;
}
