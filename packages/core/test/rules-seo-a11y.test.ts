import { describe, expect, it } from "vitest";
import { NEXT_PKG, NUXT_PKG, REACT_PKG, VUE_PKG, ANGULAR_PKG, runRule } from "./helpers.ts";

const layout = (meta: string, html = `<html lang="en">`) =>
  `${meta}\nexport default function L({children}: any) { return ${html}<body>{children}</body></html>; }`;

describe("SEO001 base metadata", () => {
  it("passes with title and description in root metadata", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "app/layout.tsx": layout(
          `export const metadata = { title: "T", description: "D" } satisfies Metadata;`,
        ),
      },
      "SEO001",
    );
    expect(r.status).toBe("passed");
  });
  it("reports missing description", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "app/layout.tsx": layout(`export const metadata = { title: "T" };`),
      },
      "SEO001",
    );
    expect(r.findings[0]?.message).toBe("Root metadata is missing: description");
  });
  it("cannot verify generateMetadata statically and says so", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "src/app/layout.tsx": layout(`export async function generateMetadata() { return {} }`),
      },
      "SEO001",
    );
    expect(r.status).toBe("passed");
    expect(r.reason).toMatch(/dynamic/);
  });
  it("checks index.html for SPAs", async () => {
    const r = await runRule(
      { "package.json": VUE_PKG, "index.html": `<html><head><title> </title></head></html>` },
      "SEO001",
    );
    expect(r.findings.map((f) => f.message)).toEqual([
      'index.html has no <meta name="description">',
      "index.html has no non-empty <title>",
    ]);
  });
  it("is not applicable when the app is private", async () => {
    const r = await runRule({ "package.json": NEXT_PKG }, "SEO001", {
      routes: { publicSite: false },
    });
    expect(r.status).toBe("not_applicable");
  });
});

describe("SEO002/SEO003 crawl files", () => {
  it("accepts Next metadata routes", async () => {
    const files = { "package.json": NEXT_PKG, "app/robots.ts": "", "app/sitemap.ts": "" };
    expect((await runRule(files, "SEO002")).status).toBe("passed");
    expect((await runRule(files, "SEO003")).status).toBe("passed");
  });
  it("accepts Nuxt modules", async () => {
    const pkg = JSON.stringify({
      dependencies: { nuxt: "4", "@nuxtjs/sitemap": "7", "@nuxtjs/robots": "5" },
    });
    expect((await runRule({ "package.json": pkg }, "SEO002")).status).toBe("passed");
    expect((await runRule({ "package.json": pkg }, "SEO003")).status).toBe("passed");
  });
});

describe("SEO004 duplicate titles", () => {
  it("finds duplicate static Next titles", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "app/a/page.tsx": `export const metadata = { title: "Same" }; export default () => null;`,
        "app/b/page.tsx": `export const metadata = { title: "Same" }; export default () => null;`,
        "app/c/page.tsx": `export const metadata = { title: "Other" }; export default () => null;`,
      },
      "SEO004",
    );
    expect(r.findings.map((f) => f.location?.file)).toEqual(["app/a/page.tsx", "app/b/page.tsx"]);
  });
});

describe("SEO005 private routes", () => {
  const cfg = { routes: { private: ["/admin/**", "/admin"] } };
  it("accepts noindex in an ancestor layout", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "app/admin/layout.tsx": `export const metadata = { robots: { index: false } };`,
        "app/admin/users/page.tsx": "export default () => null;",
      },
      "SEO005",
      cfg,
    );
    expect(r.status).toBe("passed");
  });
  it("accepts a robots Disallow for the prefix", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "app/admin/page.tsx": "",
        "public/robots.txt": "User-agent: *\nDisallow: /admin",
      },
      "SEO005",
      cfg,
    );
    expect(r.status).toBe("passed");
  });
  it("does not accept a comment that merely mentions noindex", async () => {
    const r = await runRule(
      {
        "package.json": NUXT_PKG,
        "pages/admin/index.vue": `<script setup>\n// TODO add noindex\n</script><template><p/></template>`,
      },
      "SEO005",
      cfg,
    );
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]?.message).toMatch(/server-side authorization/);
  });
});

describe("ACC001 image alt", () => {
  it('flags missing alt across JSX, Vue and Angular; accepts alt="", bindings and spreads', async () => {
    const r = await runRule(
      {
        "package.json": ANGULAR_PKG,
        "a.tsx": `import Image from "next/image"; export const A = (p: any) => <>
          <img src="a.png" />
          <img src="b.png" alt="" />
          <img {...p} />
          <Image src="c.png" width={1} height={1} />
        </>;`,
        "b.vue": `<template><img :src="x"><img :src="x" :alt="t"><img v-bind="attrs"></template>`,
        "c.component.html": `<img src="d.png"><img [src]="x" [alt]="t"><img src="e.png" alt="">`,
      },
      "ACC001",
    );
    expect(r.findings.map((f) => `${f.location?.file}:${f.location?.line}`)).toEqual([
      "a.tsx:2",
      "a.tsx:5",
      "b.vue:1",
      "c.component.html:1",
    ]);
  });
});

describe("ACC002 document language", () => {
  it("flags <html> without lang in Next root layout", async () => {
    const r = await runRule(
      { "package.json": NEXT_PKG, "app/layout.tsx": layout("", "<html>") },
      "ACC002",
    );
    expect(r.status).toBe("failed");
  });
  it("checks index.html for SPAs", async () => {
    expect(
      (
        await runRule(
          { "package.json": REACT_PKG, "index.html": `<html lang="de"></html>` },
          "ACC002",
        )
      ).status,
    ).toBe("passed");
    expect(
      (await runRule({ "package.json": REACT_PKG, "index.html": `<html></html>` }, "ACC002"))
        .status,
    ).toBe("failed");
  });
});

describe("ACC003 positive tabindex", () => {
  it("flags positive values only", async () => {
    const r = await runRule(
      {
        "package.json": VUE_PKG,
        "a.tsx": `export const A = () => <><p tabIndex={2}/><p tabIndex={0}/><p tabIndex={-1}/><p tabIndex="5"/></>;`,
        "b.vue": `<template><p tabindex="1"/><p tabindex="0"/></template>`,
      },
      "ACC003",
    );
    expect(r.findings.map((f) => f.message)).toEqual(["tabIndex=2", "tabIndex=5", "tabindex=1"]);
  });
});
