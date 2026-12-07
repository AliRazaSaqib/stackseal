import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import {
  NEXT_PKG,
  REACT_PKG,
  VUE_PKG,
  ANGULAR_PKG,
  NUXT_PKG,
  makeProject,
  runRule,
} from "./helpers.ts";

// Credential-shaped strings are assembled at runtime so this repository never
// contains a literal that secret scanners or push protection would flag.
const AWS = "AKIA" + "Q3EGRB7XK2LMNP4Z";
const GH = "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8";
const PEM = "-----BEGIN " + "RSA PRIVATE KEY-----";

describe("SEC001 raw HTML sinks", () => {
  it("finds JSX, DOM, Vue and Angular sinks", async () => {
    const r = await runRule(
      {
        "package.json": ANGULAR_PKG,
        "a.tsx": `export const A = ({h}: {h: string}) => <div dangerouslySetInnerHTML={{ __html: h }} />;`,
        "b.ts": `export function b(el: HTMLElement, v: string) { el.innerHTML = v; el.insertAdjacentHTML("beforeend", v); document.write(v); }`,
        "c.vue": `<template><div v-html="raw"></div></template>`,
        "d.component.html": `<p [innerHTML]="x"></p>`,
        "e.ts": `export const e = (s: any, v: string) => s.bypassSecurityTrustHtml(v);`,
      },
      "SEC001",
    );
    expect(r.status).toBe("warning");
    const msgs = r.findings.map((f) => f.message).sort();
    expect(msgs).toEqual([
      "Raw HTML sink: [innerHTML]",
      "Raw HTML sink: bypassSecurityTrustHtml",
      "Raw HTML sink: dangerouslySetInnerHTML",
      "Raw HTML sink: document.write",
      "Raw HTML sink: innerHTML assignment",
      "Raw HTML sink: insertAdjacentHTML",
      "Raw HTML sink: v-html",
    ]);
    expect(r.findings.every((f) => f.confidence === "potential")).toBe(true);
  });
  it("does not report sanitised values or static string assignment", async () => {
    const r = await runRule(
      {
        "package.json": VUE_PKG,
        "a.tsx": `import DOMPurify from "dompurify"; export const A = ({h}: {h: string}) => <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(h) }} />;`,
        "b.ts": `export function b(el: HTMLElement) { el.innerHTML = ""; el.innerHTML = \`<p>static</p>\`; }`,
        "c.vue": `<template><div v-html="sanitizeHtml(raw)"></div></template>`,
      },
      "SEC001",
    );
    expect(r.findings).toEqual([]);
    expect(r.status).toBe("passed");
  });
});

describe("SEC002 dynamic code", () => {
  it("finds eval, new Function and string timers but not function timers", async () => {
    const r = await runRule(
      {
        "package.json": REACT_PKG,
        "x.js": `eval(a); new Function("return 1"); setTimeout("go()", 1); setTimeout(() => go(), 1); window.eval(b); obj.eval(c);`,
      },
      "SEC002",
    );
    expect(r.findings.map((f) => f.message)).toEqual([
      "Dynamic code execution: eval()",
      "Dynamic code execution: new Function()",
      "Dynamic code execution: setTimeout() with a string",
      "Dynamic code execution: eval()",
    ]);
  });
});

describe("SEC003 secrets", () => {
  it("confirms provider-format keys as critical and redacts evidence", async () => {
    const r = await runRule(
      {
        "src/aws.ts": `export const k = "${AWS}";\nexport const g = "${GH}";`,
        "key.pem": `${PEM}\nMIIB\n`,
      },
      "SEC003",
    );
    expect(r.status).toBe("failed");
    expect(r.findings.map((f) => f.severity)).toEqual(["critical", "critical", "critical"]);
    const all = JSON.stringify(r.findings);
    expect(all).not.toContain(AWS);
    expect(all).not.toContain(GH);
    expect(r.findings[0]?.evidence).toMatch(/redacted/);
  });
  it("ignores placeholders, env var names, low-entropy values and local .env files", async () => {
    const r = await runRule(
      {
        "a.ts": `const apiKey = "your-api-key-here-please"; const password = "PASSWORD_FROM_ENV_VAR"; const secret = "aaaaaaaaaaaaaaaa"; const doc = "AKIAIOSFODNN7EXAMPLE";`,
        ".env.local": `AWS_KEY=${AWS}`,
        ".env": `TOKEN=${GH}`,
      },
      "SEC003",
    );
    expect(r.findings).toEqual([]);
  });
  it("still scans .env.example, where a real key is always a mistake", async () => {
    const r = await runRule({ ".env.example": `AWS_KEY=${AWS}` }, "SEC003");
    expect(r.findings).toHaveLength(1);
  });
  it("reports high-entropy assignments and URL credentials as potential", async () => {
    const r = await runRule(
      {
        "db.ts": `const clientSecret = "Zx9Qw2Lp8Rt5Vb3N"; const url = "postgres://admin:S3cr3tPassw0rd@db.internal:5432/app";`,
      },
      "SEC003",
    );
    expect(r.findings.map((f) => [f.confidence, f.severity])).toEqual([
      ["potential", "high"],
      ["potential", "high"],
    ]);
  });
});

describe("SEC004 committed env files", () => {
  const git = (cwd: string, ...args: string[]): void => {
    execFileSync("git", args, {
      cwd,
      stdio: "ignore",
      env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
    });
  };
  it("is unavailable outside a git repository", async () => {
    const r = await runRule({ ".env.local": "X=1" }, "SEC004");
    expect(r.status).toBe("unavailable");
  });
  it("flags tracked .env.local and secret-bearing .env, names only", async () => {
    const root = await makeProject({
      ".env.local": "A=1",
      ".env": "API_SECRET=hunter2hunter2\nPUBLIC_URL=https://x",
      ".env.production": "NEXT_PUBLIC_SITE=https://x",
      ".gitignore": "",
    });
    git(root, "init", "-q");
    git(root, "add", "-A");
    const r = await runRule(root, "SEC004");
    expect(r.status).toBe("failed");
    const msgs = r.findings.map((f) => f.message);
    expect(msgs).toContain("Local env file is committed: .env.local");
    expect(msgs.some((m) => m.includes("API_SECRET"))).toBe(true);
    expect(msgs.some((m) => m.includes(".env.production"))).toBe(false);
    expect(JSON.stringify(r)).not.toContain("hunter2");
    expect(msgs.some((m) => m.includes("not git-ignored"))).toBe(true);
  });
});

describe("SEC005 public env secrets", () => {
  it("flags public-prefixed secret names but not public-by-design names", async () => {
    const r = await runRule(
      {
        ".env.example":
          "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=\nNEXT_PUBLIC_SUPABASE_ANON_KEY=\nNEXT_PUBLIC_MAPBOX_TOKEN=",
        "a.ts": "import.meta.env.VITE_DB_PASSWORD; process.env.STRIPE_SECRET_KEY;",
      },
      "SEC005",
    );
    expect(r.findings.map((f) => f.evidence)).toEqual([
      "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
      "VITE_DB_PASSWORD",
    ]);
  });
});

describe("SEC006 security headers", () => {
  it("is not applicable to SPAs", async () => {
    expect((await runRule({ "package.json": REACT_PKG }, "SEC006")).status).toBe("not_applicable");
  });
  it("passes when next.config defines headers()", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "next.config.mjs": "export default { async headers() { return [] } }",
      },
      "SEC006",
    );
    expect(r.status).toBe("passed");
  });
  it("warns for Nuxt without nuxt-security or routeRules headers", async () => {
    const r = await runRule(
      { "package.json": NUXT_PKG, "nuxt.config.ts": "export default defineNuxtConfig({})" },
      "SEC006",
    );
    expect(r.status).toBe("warning");
  });
});
