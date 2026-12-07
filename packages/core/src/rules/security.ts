import { isIgnored, isGitRepo } from "../git.ts";
import { LOCKFILES } from "../fs/files.ts";
import { basename } from "../paths.ts";
import type { RawFinding, Rule } from "../engine/types.ts";
import { position, walk } from "../parsers/typescript.ts";
import { excerpt, redactSecret } from "../redact.ts";
import { sha256 } from "../hash.ts";
import {
  PLACEHOLDER,
  entropy,
  htmlTemplates,
  lineAt,
  scripts,
  vueElements,
  vueTemplates,
} from "./helpers.ts";
import { lineCol } from "../fs/files.ts";

const SANITIZED = /\bsanitize\w*\s*\(/i;

export const htmlInjectionSinks: Rule = {
  id: "SEC001",
  version: 1,
  title: "No unsanitised raw-HTML sinks",
  category: "security",
  severity: "high",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Finds XSS sinks: dangerouslySetInnerHTML, innerHTML/outerHTML assignment, insertAdjacentHTML, document.write, Vue v-html, Angular [innerHTML] and DomSanitizer.bypassSecurityTrust*. Values passed through a `sanitize*()` call (e.g. DOMPurify.sanitize) are not reported.",
  remediation:
    "Render text instead of HTML. If HTML is required, sanitise it with a maintained sanitiser (DOMPurify) at the sink, and add a CSP. Never bypass Angular's sanitiser for user-influenced data.",
  applies: () => true,
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    const add = (file: string, line: number, what: string, code: string, column?: number): void => {
      out.push({
        message: `Raw HTML sink: ${what}`,
        file,
        line,
        column,
        evidence: excerpt(code),
        key: `${what}|${excerpt(code)}`,
      });
    };
    for await (const { file, sf, lineOffset } of scripts(ctx)) {
      walk(ts, sf, (node) => {
        if (ts.isJsxAttribute(node) && node.name.getText(sf) === "dangerouslySetInnerHTML") {
          const text = node.getText(sf);
          if (!SANITIZED.test(text))
            add(file, position(sf, node, lineOffset).line, "dangerouslySetInnerHTML", text);
        } else if (
          ts.isBinaryExpression(node) &&
          node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          ts.isPropertyAccessExpression(node.left)
        ) {
          const prop = node.left.name.text;
          if (
            (prop === "innerHTML" || prop === "outerHTML") &&
            !ts.isStringLiteral(node.right) &&
            !ts.isNoSubstitutionTemplateLiteral(node.right) &&
            !SANITIZED.test(node.right.getText(sf))
          ) {
            add(file, position(sf, node, lineOffset).line, `${prop} assignment`, node.getText(sf));
          }
        } else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
          const name = node.expression.name.text;
          const target = node.expression.expression.getText(sf);
          const argText = node.arguments.map((a) => a.getText(sf)).join(",");
          if (name === "insertAdjacentHTML" && !SANITIZED.test(argText))
            add(file, position(sf, node, lineOffset).line, "insertAdjacentHTML", node.getText(sf));
          else if ((name === "write" || name === "writeln") && target === "document")
            add(file, position(sf, node, lineOffset).line, `document.${name}`, node.getText(sf));
          else if (/^bypassSecurityTrust(Html|Script|Style|Url|ResourceUrl)$/.test(name))
            add(file, position(sf, node, lineOffset).line, name, node.getText(sf));
        }
      });
    }
    for await (const { file, ast } of vueTemplates(ctx)) {
      for (const el of vueElements(ast)) {
        for (const p of el.props) {
          if (p.type === 7 && p.name === "html" && !SANITIZED.test(p.exp?.content ?? "")) {
            add(file, p.loc.start.line, "v-html", `v-html="${p.exp?.content ?? ""}"`);
          }
        }
      }
    }
    for await (const { file, elements } of htmlTemplates(ctx)) {
      for (const el of elements) {
        for (const [name, value] of Object.entries(el.attrs)) {
          if (/^\[(innerHTML|outerHTML)\]$/i.test(name) && !SANITIZED.test(value))
            add(file, el.line, name, `${name}="${value}"`);
        }
      }
    }
    return out;
  },
};

export const dynamicCodeExecution: Rule = {
  id: "SEC002",
  version: 1,
  title: "No dynamic code execution",
  category: "security",
  severity: "high",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Finds eval(), new Function(), and setTimeout/setInterval called with a string, which turn data into code.",
  remediation:
    "Replace with explicit logic, a lookup table or JSON.parse. Pass functions, not strings, to timers. A strict CSP without 'unsafe-eval' blocks these at runtime.",
  applies: () => true,
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    for await (const { file, sf, lineOffset } of scripts(ctx)) {
      walk(ts, sf, (node) => {
        let what: string | undefined;
        if (ts.isCallExpression(node)) {
          const callee = node.expression;
          const name = ts.isIdentifier(callee)
            ? callee.text
            : ts.isPropertyAccessExpression(callee) &&
                /^(window|globalThis|self)$/.test(callee.expression.getText(sf))
              ? callee.name.text
              : undefined;
          if (name === "eval") what = "eval()";
          else if (
            (name === "setTimeout" || name === "setInterval") &&
            node.arguments[0] &&
            (ts.isStringLiteral(node.arguments[0]) ||
              ts.isTemplateExpression(node.arguments[0]) ||
              ts.isNoSubstitutionTemplateLiteral(node.arguments[0]))
          )
            what = `${name}() with a string`;
          else if (name === "Function") what = "Function()";
        } else if (
          ts.isNewExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === "Function"
        ) {
          what = "new Function()";
        }
        if (what)
          out.push({
            message: `Dynamic code execution: ${what}`,
            ...position(sf, node, lineOffset),
            file,
            evidence: excerpt(node.getText(sf)),
            key: `${what}|${excerpt(node.getText(sf))}`,
          });
      });
    }
    return out;
  },
};

interface SecretPattern {
  name: string;
  re: RegExp;
  confidence: "confirmed" | "potential";
  severity: "critical" | "high" | "medium";
  /** Capture group holding the secret (default 0). */
  group?: number;
  /** Require high entropy (generic assignments only: names alone prove nothing). */
  entropyCheck?: boolean;
}

/** Provider formats with distinctive prefixes: a match is a real credential shape. */
export const SECRET_PATTERNS: SecretPattern[] = [
  {
    name: "AWS access key ID",
    re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    confidence: "confirmed",
    severity: "critical",
  },
  {
    name: "GitHub token",
    re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{22,255})\b/g,
    confidence: "confirmed",
    severity: "critical",
  },
  {
    name: "Stripe live secret key",
    re: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b/g,
    confidence: "confirmed",
    severity: "critical",
  },
  {
    name: "Slack token",
    re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
    confidence: "confirmed",
    severity: "critical",
  },
  {
    name: "Anthropic API key",
    re: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
    confidence: "confirmed",
    severity: "critical",
  },
  {
    name: "OpenAI API key",
    re: /\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,}\b|\bsk-[A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20}\b/g,
    confidence: "confirmed",
    severity: "critical",
  },
  {
    name: "npm token",
    re: /\bnpm_[A-Za-z0-9]{36}\b/g,
    confidence: "confirmed",
    severity: "critical",
  },
  {
    name: "Private key",
    re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/g,
    confidence: "confirmed",
    severity: "critical",
  },
  // Google API keys are often intentionally public (Firebase, Maps) but must be restricted.
  {
    name: "Google API key",
    re: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    confidence: "potential",
    severity: "medium",
  },
  {
    name: "Credentials in URL",
    re: /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:@/"'`]{1,64}:([^\s@/"'`]{6,128})@[^\s"'`]+/gi,
    confidence: "potential",
    severity: "high",
    group: 1,
    entropyCheck: false,
  },
  {
    name: "Hard-coded secret assignment",
    re: /\b[A-Za-z0-9_]*(?:password|passwd|secret|api_?key|apikey|access_?token|auth_?token|private_?key|client_?secret)[A-Za-z0-9_]*["']?\s*[:=]\s*["'`]([^"'`\s]{12,200})["'`]/gi,
    confidence: "potential",
    severity: "high",
    group: 1,
    entropyCheck: true,
  },
];

const ENV_FILE = /^\.env(\..+)?$/;
const ENV_TEMPLATE = /\.(example|sample|template|dist|defaults?)$/;

export const hardcodedSecrets: Rule = {
  id: "SEC003",
  version: 1,
  title: "No hard-coded secrets",
  category: "security",
  severity: "critical",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Scans text files for credential formats with distinctive prefixes (confirmed) and high-entropy secret-like assignments (potential). Placeholders are ignored. Local .env files are skipped (they are meant to hold secrets; SEC004 checks they are not committed). Evidence is always redacted.",
  remediation:
    "Revoke and rotate the credential first: it must be treated as leaked. Then load it from the environment or a secret manager, and purge it from git history if it was committed.",
  applies: () => true,
  async check(ctx) {
    const out: RawFinding[] = [];
    for (const file of ctx.files.all) {
      const name = basename(file);
      if (LOCKFILES.includes(name)) continue;
      if (ENV_FILE.test(name) && !ENV_TEMPLATE.test(name)) continue;
      const text = await ctx.files.read(file);
      if (!text) continue;
      for (const p of SECRET_PATTERNS) {
        for (const m of text.matchAll(p.re)) {
          const secret = m[p.group ?? 0] ?? m[0];
          const line = lineCol(text, m.index ?? 0).line;
          if (PLACEHOLDER.test(secret) || PLACEHOLDER.test(m[0])) continue;
          if (p.entropyCheck) {
            if (entropy(secret) < 3.5 || !/\d/.test(secret) || !/[A-Za-z]/.test(secret)) continue;
            if (/^[A-Z0-9_]+$/.test(secret)) continue; // an env var name, not a value
          }
          out.push({
            message: `${p.name} in source`,
            file,
            line,
            evidence: `${p.name}: ${redactSecret(secret)}`,
            key: `${p.name}|${sha256(secret)}`,
            confidence: p.confidence,
            severity: p.severity,
          });
        }
      }
      if (lineAt(text, 1).length > 5000) continue; // minified: one pass is enough
    }
    return out;
  },
};

const SECRETISH_NAME =
  /(SECRET|PASSWORD|PASSWD|PRIVATE|TOKEN|API_?KEY|CREDENTIAL|DATABASE_URL|DB_URL)/;

export const committedEnvFiles: Rule = {
  id: "SEC004",
  version: 1,
  title: "Local env files are not committed",
  category: "security",
  severity: "high",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Uses git to list tracked files. `.env*.local` files must never be tracked; other tracked .env files are reported when they assign non-empty values to secret-looking names. Also checks that `.env.local` is git-ignored. Values are never read into the report.",
  remediation:
    "`git rm --cached <file>`, add `.env*.local` (and `.env` if it holds secrets) to .gitignore, rotate anything it contained, and keep a value-free `.env.example`.",
  applies: () => true,
  async check(ctx) {
    if (!(await isGitRepo(ctx.root)))
      return {
        unavailable:
          "Not a git repository (or git is not installed): cannot tell which files are committed",
      };
    const tracked = await ctx.tracked();
    if (!tracked) return { unavailable: "git ls-files failed" };
    const out: RawFinding[] = [];
    for (const file of tracked) {
      const name = basename(file);
      if (!ENV_FILE.test(name) || ENV_TEMPLATE.test(name)) continue;
      if (name.endsWith(".local")) {
        out.push({ message: `Local env file is committed: ${file}`, file, key: file });
        continue;
      }
      const text = await ctx.files.read(file);
      if (!text) continue;
      const names = text
        .split(/\r?\n/)
        .map((l) => /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(l))
        .filter(
          (m): m is RegExpExecArray =>
            m !== null &&
            SECRETISH_NAME.test(m[1] ?? "") &&
            (m[2] ?? "").replace(/["'\s]/g, "").length > 0 &&
            !PLACEHOLDER.test(m[2] ?? ""),
        )
        .map((m) => m[1] as string);
      if (names.length > 0) {
        out.push({
          message: `Committed env file assigns values to secret-looking variables: ${names.join(", ")}`,
          file,
          evidence: `variables: ${names.join(", ")} (values not shown)`,
          key: `${file}|${names.join(",")}`,
        });
      }
    }
    const ignored = await isIgnored(ctx.root, ".env.local");
    if (ignored === false) {
      out.push({
        message:
          "`.env.local` is not git-ignored: a local secret file could be committed by accident",
        confidence: "potential",
        severity: "low",
        key: "gitignore",
      });
    }
    return out;
  },
};

const PUBLIC_PREFIX =
  /\b(NEXT_PUBLIC_|NUXT_PUBLIC_|VITE_|REACT_APP_|EXPO_PUBLIC_|NG_APP_|PUBLIC_)([A-Z0-9_]*?(?:SECRET|PASSWORD|PASSWD|PRIVATE_KEY|SERVICE_ROLE|SERVICE_KEY|DATABASE_URL|DB_URL|ADMIN_TOKEN)[A-Z0-9_]*)\b/g;

export const publicEnvSecrets: Rule = {
  id: "SEC005",
  version: 1,
  title: "Secrets are not exposed through public env prefixes",
  category: "security",
  severity: "high",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Variables prefixed NEXT_PUBLIC_, VITE_, NUXT_PUBLIC_, REACT_APP_, PUBLIC_ … are inlined into the browser bundle. A secret-looking name with such a prefix (…_SECRET, …_SERVICE_ROLE, …_DATABASE_URL) is almost always a leak. Names only; values are never read.",
  remediation:
    "Rename without the public prefix and read it only in server code (Route Handlers, server routes, Server Components). Rotate the value if it has been deployed.",
  applies: () => true,
  async check(ctx) {
    const out: RawFinding[] = [];
    const candidates = ctx.files.all.filter(
      (f) => ENV_FILE.test(basename(f)) || /\.(?:[cm]?[jt]sx?|vue|json)$/.test(f),
    );
    for (const file of candidates) {
      if (LOCKFILES.includes(basename(file))) continue;
      const text = await ctx.files.read(file);
      if (!text) continue;
      const seen = new Set<string>();
      for (const m of text.matchAll(PUBLIC_PREFIX)) {
        const varName = m[0];
        if (seen.has(varName)) continue;
        seen.add(varName);
        out.push({
          message: `${varName} looks like a secret but its prefix exposes it to the browser`,
          file,
          line: lineCol(text, m.index ?? 0).line,
          evidence: varName,
          key: varName,
        });
      }
    }
    return out;
  },
};

export const securityHeaders: Rule = {
  id: "SEC006",
  version: 1,
  title: "Security headers are configured",
  category: "security",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Static check for a place that sets response headers (CSP, frame/MIME/referrer policies): next.config headers(), middleware/proxy, vercel.json, netlify.toml or _headers, nuxt-security or Nuxt routeRules headers. It cannot see headers set by a CDN or reverse proxy; verify deployed responses.",
  remediation:
    "Configure CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `frame-ancestors` (or X-Frame-Options), `Permissions-Policy`, and HSTS on HTTPS. Test in report-only mode before enforcing CSP.",
  applies: (ctx) =>
    ctx.hasFramework("nextjs", "nuxt") ||
    "SPA headers are set by the hosting layer; verify deployed responses",
  async check(ctx) {
    const candidates = [
      ...ctx.files.match([
        "next.config.{js,mjs,cjs,ts,mts}",
        "{src/,}{middleware,proxy}.{ts,js}",
        "nuxt.config.{ts,js,mjs}",
        "server/middleware/**/*.{ts,js}",
      ]),
      ...ctx.files.match(["vercel.json", "netlify.toml", "public/_headers", "_headers"]),
    ];
    for (const file of candidates) {
      const text = (await ctx.files.read(file)) ?? "";
      if (
        /Content-Security-Policy|X-Content-Type-Options|X-Frame-Options|Strict-Transport-Security|Referrer-Policy|nuxt-security|\bheaders\s*\(|"headers"\s*:|\[\[headers\]\]|setResponseHeaders?\s*\(/i.test(
          text,
        )
      )
        return [];
    }
    if ("nuxt-security" in ctx.deps) return [];
    return [
      {
        message:
          "No security-header configuration found in the project (static check; headers may be set by your host or proxy)",
        key: "headers",
      },
    ];
  },
};
