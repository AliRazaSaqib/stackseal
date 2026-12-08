import type * as TS from "typescript";
import type { RawFinding, Rule, RuleContext } from "../engine/types.ts";
import { hasDirective, position } from "../parsers/typescript.ts";
import { isTestFile } from "./helpers.ts";

/**
 * SEC013: server entry points that never look at the session. Server Actions,
 * route handlers and Nuxt server handlers are public HTTP endpoints, so in an app
 * with signed-in areas each one must authenticate and authorize itself (UI that
 * hides a button is not authorization). A static heuristic: it looks for a
 * session or permission check in the entry point, never proves one is correct.
 */

/** A call that checks who the caller is (auth libraries and common helper names). */
const AUTH_CALL =
  /\b(?:auth|getServerSession|getSession|getUserSession|requireUserSession|requireUser|requireAuth|requireSession|requireRole|requirePermission|requireAdmin|currentUser|getCurrentUser|getUser|verifySession|validateRequest|validateSession|checkAuth|ensureAuth|ensureUser|isAuthenticated|authorize|withAuth|protect|getToken|getAuth|serverSupabaseUser|verifyToken|verifyJwt|jwtVerify|verifyIdToken)\s*\(/;
/**
 * The caller is identified by middleware (Nuxt), by a verified webhook signature, or
 * the handler rejects anonymous callers itself (an explicit 401/403, Next's unauthorized()).
 */
const OTHER_PROOF =
  /event\.context\.(?:user|auth|session)\b|constructEvent\s*\(|verifySignature\s*\(|verifyWebhook\s*\(|timingSafeEqual\s*\(|new\s+Webhook\s*\(|status(?:Code)?:\s*40[13]\b|\b(?:unauthorized|forbidden)\s*\(\s*\)/;
/** Sign-in, sign-up and similar flows are public by design. */
const PUBLIC_ACTION =
  /^(?:sign[-_]?in|sign[-_]?up|log[-_]?in|login|register|sign[-_]?out|log[-_]?out|logout|forgot|reset|verify|subscribe|unsubscribe|contact|newsletter|feedback|send[-_]?magic)/i;
const PUBLIC_PATH =
  /(?:^|\/)(?:auth|health|healthz|ping|ready|readiness|liveness|version|og|webhooks?)(?:\/|\.|$)|\[\.\.\.nextauth\]/i;
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const checks = (text: string) => AUTH_CALL.test(text) || OTHER_PROOF.test(text);

function applies(ctx: RuleContext): true | string {
  if (!ctx.hasFramework("nextjs", "nuxt")) return "Only applies to Next.js and Nuxt server code";
  const signedIn =
    ctx.config.routes.private.length > 0 ||
    !ctx.config.routes.publicSite ||
    ctx.profile.auth.length > 0;
  return (
    signedIn ||
    "No private routes, private app or auth library: public endpoints are expected (configure routes.private to enable)"
  );
}

/** Exported functions of a module: name, node and whether they are async. */
function exportedFunctions(
  ts: typeof TS,
  sf: TS.SourceFile,
): Array<{ name: string; node: TS.Node }> {
  const out: Array<{ name: string; node: TS.Node }> = [];
  const exported = (n: TS.Node) =>
    ts.canHaveModifiers(n) &&
    (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name && exported(stmt))
      out.push({ name: stmt.name.text, node: stmt });
    else if (ts.isVariableStatement(stmt) && exported(stmt))
      for (const d of stmt.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.initializer) out.push({ name: d.name.text, node: d });
  }
  return out;
}

async function nextEntryPoints(ctx: RuleContext, out: RawFinding[]): Promise<void> {
  const ts = await ctx.parsers.ts();
  const files = ctx.files.withExtensions([".ts", ".tsx", ".js", ".jsx", ".mjs"]);
  for (const file of files) {
    if (isTestFile(file) || file.endsWith(".d.ts")) continue;
    const route = /(?:^|\/)app\/(?:.*\/)?route\.[cm]?[jt]sx?$/.test(file);
    for (const { sf, lineOffset } of await ctx.parsers.scriptsOf(file)) {
      const action = hasDirective(ts, sf, "use server");
      if (!action && !route) continue;
      for (const fn of exportedFunctions(ts, sf)) {
        const text = fn.node.getText(sf);
        if (route) {
          if (!/^(GET|POST|PUT|PATCH|DELETE)$/.test(fn.name) || PUBLIC_PATH.test(file)) continue;
          if (checks(text)) continue;
          const mutating = MUTATING.has(fn.name);
          out.push({
            message: `Route handler ${fn.name} has no authentication check${mutating ? "" : " (fine if this data is public)"}`,
            file,
            ...position(sf, fn.node, lineOffset),
            evidence: `export ${fn.name}`,
            key: `route|${fn.name}`,
            severity: mutating ? "medium" : "low",
          });
        } else {
          if (PUBLIC_ACTION.test(fn.name) || checks(text)) continue;
          out.push({
            message: `Server Action ${fn.name}() has no authentication check: it is a public POST endpoint`,
            file,
            ...position(sf, fn.node, lineOffset),
            evidence: `"use server" ${fn.name}`,
            key: `action|${fn.name}`,
            severity: "medium",
          });
        }
      }
    }
  }
}

async function nuxtHandlers(ctx: RuleContext, out: RawFinding[]): Promise<void> {
  // A server middleware that checks the session covers every handler.
  for (const mw of ctx.files.match("server/middleware/**/*.{ts,js,mjs}"))
    if (checks((await ctx.files.read(mw)) ?? "")) return;
  for (const file of ctx.files.match("server/{api,routes}/**/*.{ts,js,mjs}")) {
    if (isTestFile(file) || PUBLIC_PATH.test(file.replace(/^server\/(api|routes)\//, ""))) continue;
    const text = (await ctx.files.read(file)) ?? "";
    if (!/define(?:Cached)?EventHandler\s*\(/.test(text) || checks(text)) continue;
    const method = /\.(get|post|put|patch|delete)\.[cm]?[jt]s$/.exec(file)?.[1]?.toUpperCase();
    const mutating = method
      ? MUTATING.has(method)
      : /\breadBody|readValidatedBody|readMultipartFormData|readFormData\b/.test(text);
    out.push({
      message: `Server handler has no authentication check${mutating ? "" : " (fine if this data is public)"}`,
      file,
      evidence: method ? `${method} handler` : "defineEventHandler",
      key: "nuxt-handler",
      severity: mutating ? "medium" : "low",
    });
  }
}

export const serverEntryAuthentication: Rule = {
  id: "SEC013",
  version: 1,
  title: "Server entry points check authentication",
  category: "security",
  severity: "medium",
  confidence: "potential",
  evidenceKind: "static",
  description:
    'In Next.js and Nuxt apps with private routes, a private app or an auth library: flags Server Actions (`"use server"` modules), App Router route handlers and Nuxt `server/api` and `server/routes` handlers whose code calls no session or permission check (`auth()`, `getServerSession`, `requireUser`, `requireUserSession`, `getUser`…, `event.context.user`, or an explicit 401/403 response). Writes (POST, PUT, PATCH, DELETE, actions, handlers that read a body) are medium; reads are low. Sign-in and sign-up flows, auth library routes, health checks and signature-verified webhooks are skipped, and a Nuxt server middleware that checks the session covers every handler. Heuristic: a check inside a called helper is not seen, and a check that is present may still be wrong.',
  remediation:
    "Check the session at the start of every Server Action, route handler and server handler (`const user = await requireUser()`), then authorize the specific record (`invoice.ownerId === user.id`), and deny by default. Hiding UI and middleware redirects are not authorization. For an endpoint that is intentionally public, record an exception with the reason.",
  applies,
  async check(ctx) {
    const out: RawFinding[] = [];
    if (ctx.hasFramework("nextjs")) await nextEntryPoints(ctx, out);
    if (ctx.hasFramework("nuxt")) await nuxtHandlers(ctx, out);
    return out;
  },
};
