import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DOCS, rewriteDocHref } from "../lib/docs";
import { slugify } from "../lib/rehype-slug.mjs";

describe("docs registry", () => {
  it("points every page at a file that exists", () => {
    for (const d of DOCS)
      expect(existsSync(new URL(`../../../${d.source}`, import.meta.url)), d.source).toBe(true);
    expect(new Set(DOCS.map((d) => d.slug)).size).toBe(DOCS.length);
  });

  it("has a content loader for every page and no orphans", () => {
    // lib/content.ts imports Markdown (bundler-only), so compare its source text.
    const content = readFileSync(new URL("../lib/content.ts", import.meta.url), "utf8");
    const loaders = [
      ...content.matchAll(
        /^\s+"?([a-z-]+)"?: \(\) =>\s*\n?\s*import\("\.\.\/\.\.\/\.\.\/([^"]+)"\)/gm,
      ),
    ].map((m) => `${m[1]}=${m[2]}`);
    expect(loaders.sort()).toEqual(DOCS.map((d) => `${d.slug}=${d.source}`).sort());
  });

  it("rewrites links between rendered docs to site routes", () => {
    expect(rewriteDocHref("security.md", "skills/stackseal/references/workflows.md")).toBe(
      "/docs/security",
    );
    expect(rewriteDocHref("framework-react.md#state", "skills/stackseal/references/cli.md")).toBe(
      "/docs/react#state",
    );
    expect(rewriteDocHref("scoring.md", "docs/ARCHITECTURE.md")).toBe("/docs/scoring");
    expect(rewriteDocHref("../CHANGELOG.md", "docs/STATUS.md")).toBe("/changelog");
  });

  it("sends other repository paths to GitHub and leaves URLs and anchors alone", () => {
    expect(
      rewriteDocHref("../packages/contracts/schema/config.schema.json", "docs/configuration.md"),
    ).toBe(
      "https://github.com/AliRazaSaqib/stackseal/blob/main/packages/contracts/schema/config.schema.json",
    );
    expect(rewriteDocHref("https://example.org/x", "docs/configuration.md")).toBe(
      "https://example.org/x",
    );
    expect(rewriteDocHref("#exit-codes", "skills/stackseal/references/cli.md")).toBe("#exit-codes");
    // Only web and mail schemes survive.
    expect(rewriteDocHref("javascript:alert(1)", "docs/configuration.md")).toBe("#");
    expect(rewriteDocHref("data:text/html,x", "docs/configuration.md")).toBe("#");
  });

  it("slugifies headings like GitHub", () => {
    expect(slugify("Exit codes")).toBe("exit-codes");
    expect(slugify("Rendered checks (`audit` and `gate`)")).toBe("rendered-checks-audit-and-gate");
  });
});
