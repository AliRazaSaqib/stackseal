import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { BrowserType } from "playwright-core";

export interface AxeViolation {
  id: string;
  impact: "minor" | "moderate" | "serious" | "critical" | null;
  help: string;
  helpUrl: string;
  nodes: { target: unknown[] }[];
}

export interface AxeRun {
  route: string;
  violations: AxeViolation[];
  error?: string;
}

export const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Optional peers, resolved from StackSeal's own install, never from the analysed project. */
export async function loadBrowserDeps(): Promise<
  { chromium: BrowserType; axeSource: string } | { missing: string }
> {
  let chromium: BrowserType;
  try {
    ({ chromium } = await import("playwright-core"));
  } catch {
    return {
      missing:
        "playwright-core is not installed next to StackSeal (npm i -D playwright-core axe-core, then npx playwright-core install chromium)",
    };
  }
  try {
    const require = createRequire(import.meta.url);
    const axeSource = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");
    return { chromium, axeSource };
  } catch {
    return { missing: "axe-core is not installed next to StackSeal (npm i -D axe-core)" };
  }
}

/**
 * Loads each route in headless Chromium and runs axe-core. Requests to other
 * origins are blocked, so the check never contacts third parties.
 */
export async function runAxe(
  chromium: BrowserType,
  axeSource: string,
  origin: URL,
  routes: string[],
): Promise<AxeRun[]> {
  const browser = await chromium.launch({ headless: true });
  try {
    // bypassCSP: the app's own CSP would otherwise block the injected axe-core script
    // (a strict CSP is exactly what SEC007 asks for). It affects this audit session only.
    const context = await browser.newContext({
      javaScriptEnabled: true,
      serviceWorkers: "block",
      bypassCSP: true,
    });
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === origin.origin || url.protocol === "data:"
        ? route.continue()
        : route.abort();
    });
    const runs: AxeRun[] = [];
    for (const r of routes) {
      const page = await context.newPage();
      try {
        await page.goto(new URL(r, origin).toString(), { waitUntil: "load", timeout: 30_000 });
        await page.addScriptTag({ content: axeSource });
        const violations = (await page.evaluate(
          // Runs inside the page: `axe` is the global injected above.
          (tags) =>
            (
              globalThis as unknown as {
                axe: { run: (c: unknown, o: unknown) => Promise<{ violations: unknown[] }> };
                document: unknown;
              }
            ).axe
              .run((globalThis as unknown as { document: unknown }).document, {
                runOnly: { type: "tag", values: tags },
                resultTypes: ["violations"],
              })
              .then((x) => x.violations),
          AXE_TAGS,
        )) as AxeViolation[];
        runs.push({ route: r, violations });
      } catch (e) {
        runs.push({
          route: r,
          violations: [],
          error: (e as Error).message.split("\n")[0]?.slice(0, 200) ?? "error",
        });
      } finally {
        await page.close();
      }
    }
    return runs;
  } finally {
    await browser.close();
  }
}
