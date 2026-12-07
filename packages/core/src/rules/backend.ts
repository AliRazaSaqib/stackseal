import type * as TS from "typescript";
import type { RawFinding, Rule, RuleContext } from "../engine/types.ts";
import { position } from "../parsers/typescript.ts";
import { isTestFile, scripts } from "./helpers.ts";

/**
 * Backend, database and observability rules (spec §11, §12). Static and
 * conservative: each one names the exact call it saw, and anything that
 * depends on where a value comes from is reported as potential.
 */

// ---------------------------------------------------------------- helpers

function calleeParts(
  ts: typeof TS,
  call: TS.CallExpression,
): { object: string | undefined; method: string | undefined } {
  const e = call.expression;
  if (ts.isPropertyAccessExpression(e))
    return { object: e.expression.getText(), method: e.name.text };
  if (ts.isIdentifier(e)) return { object: undefined, method: e.text };
  return { object: undefined, method: undefined };
}

function isFunctionLike(ts: typeof TS, n: TS.Node): boolean {
  return ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n);
}

/** `req.body`, `request.query`, `ctx.request.body`, `req.params`… */
function isRawRequestInput(ts: typeof TS, n: TS.Node): string | undefined {
  let e = n;
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e))
    e = e.expression;
  if (!ts.isPropertyAccessExpression(e)) return undefined;
  if (!/^(body|query|params)$/.test(e.name.text)) return undefined;
  const obj = e.expression.getText();
  return /^(req|request|ctx\.request|c\.req|event\.node\.req)$/.test(obj)
    ? `${obj}.${e.name.text}`
    : undefined;
}

/** Project scripts without test files, which exercise these patterns on purpose. */
async function* sourceScripts(ctx: RuleContext) {
  for await (const s of scripts(ctx)) if (!isTestFile(s.file)) yield s;
}

const hasDep = (ctx: RuleContext, ...names: string[]): boolean => names.some((n) => n in ctx.deps);

// ---------------------------------------------------------------- PRV001

const LOGGER_OBJECT =
  /^(console|logger|log|this\.logger|this\.log|app\.log|fastify\.log|req\.log|pino|winston|bunyan|Sentry)$/;
const LOG_METHOD = /^(log|info|warn|error|debug|trace|fatal|verbose|captureMessage)$/;
const SENSITIVE =
  /(password|passwd|passphrase|secret|apikey|accesstoken|refreshtoken|idtoken|authtoken|sessiontoken|privatekey|creditcard|cardnumber|cvv|cvc|ssn|socialsecurity)$|^(token|jwt|authorization|cookie|cookies|pin|otp)$/;
const MASKING = /mask|redact|hash|sanitize|scrub|omit|censor|truncate|last4|fingerprint/i;
const normalise = (name: string): string => name.toLowerCase().replace(/[_-]/g, "");

/** The sensitive name an expression logs, if any. Presence checks and masking calls are fine. */
function sensitiveIn(ts: typeof TS, root: TS.Node): string | undefined {
  let hit: string | undefined;
  const visit = (n: TS.Node): void => {
    if (hit) return;
    if (
      ts.isStringLiteral(n) ||
      ts.isNoSubstitutionTemplateLiteral(n) ||
      ts.isNumericLiteral(n) ||
      isFunctionLike(ts, n) ||
      ts.isTypeOfExpression(n) ||
      (ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.ExclamationToken)
    )
      return;
    if (ts.isTemplateExpression(n)) {
      for (const span of n.templateSpans) visit(span.expression);
      return;
    }
    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText();
      if (MASKING.test(callee) || callee === "Boolean") return;
      for (const a of n.arguments) visit(a);
      visit(n.expression);
      return;
    }
    if (ts.isPropertyAccessExpression(n)) {
      if (/^(length|size)$/.test(n.name.text)) return;
      const raw = isRawRequestInput(ts, n);
      if (
        raw === undefined &&
        /^(headers|cookies)$/.test(n.name.text) &&
        /^(req|request)$/.test(n.expression.getText())
      ) {
        hit = n.getText();
        return;
      }
      if (SENSITIVE.test(normalise(n.name.text))) {
        hit = n.getText();
        return;
      }
      if (raw && raw.endsWith(".body")) {
        hit = raw;
        return;
      }
      visit(n.expression);
      return;
    }
    if (ts.isElementAccessExpression(n)) {
      const arg = n.argumentExpression;
      if (ts.isStringLiteral(arg) && SENSITIVE.test(normalise(arg.text))) {
        hit = n.getText();
        return;
      }
      visit(n.expression);
      return;
    }
    if (ts.isPropertyAssignment(n)) {
      visit(n.initializer);
      return;
    }
    if (ts.isIdentifier(n)) {
      if (SENSITIVE.test(normalise(n.text))) hit = n.text;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(root);
  return hit;
}

export const sensitiveLogging: Rule = {
  id: "PRV001",
  version: 1,
  title: "Logs do not contain credentials or personal data",
  category: "privacy",
  severity: "medium",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Finds console and logger calls (console, logger, pino, winston, req.log, Sentry.captureMessage) whose arguments include a password, token, secret, API key, authorization header, cookie, card number or similar, or a whole request body or header set. Message strings, presence checks (`!!token`), `.length` and values passed through a mask/redact/hash helper are ignored. Test files are skipped.",
  remediation:
    "Log an identifier or an outcome instead of the value (`login failed for user 42`). Configure logger redaction (pino `redact`, winston format) for request objects, and never log whole request bodies or headers in production.",
  applies: () => true,
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    for await (const { file, sf, lineOffset } of sourceScripts(ctx)) {
      const visit = (node: TS.Node): void => {
        if (ts.isCallExpression(node)) {
          const { object, method } = calleeParts(ts, node);
          if (object && method && LOGGER_OBJECT.test(object) && LOG_METHOD.test(method)) {
            for (const arg of node.arguments) {
              const what = sensitiveIn(ts, arg);
              if (what) {
                out.push({
                  message: `${object}.${method}() logs ${what}`,
                  file,
                  ...position(sf, node, lineOffset),
                  evidence: `${object}.${method}(… ${what} …)`,
                  key: `${object}.${method}|${what}`,
                });
                break;
              }
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return out;
  },
};

// ---------------------------------------------------------------- SEC008

const SQL_START =
  /^\s*\(?\s*(select|insert|update|delete|with|replace|merge|upsert|call|exec(ute)?|create|drop|alter|truncate|grant)\b/i;
const UNSAFE_RAW = /^\$(queryRawUnsafe|executeRawUnsafe)$/;

function leftmostString(ts: typeof TS, n: TS.Node): string | undefined {
  let e = n;
  while (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) e = e.left;
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
  if (ts.isTemplateExpression(e)) return e.head.text;
  return undefined;
}

/** A SQL string assembled from values: template substitutions or `+` concatenation. */
function interpolatedSql(ts: typeof TS, arg: TS.Expression): boolean {
  if (ts.isTemplateExpression(arg)) return SQL_START.test(arg.head.text);
  if (ts.isBinaryExpression(arg) && arg.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const text = leftmostString(ts, arg);
    return text !== undefined && SQL_START.test(text);
  }
  return false;
}

export const sqlInjection: Rule = {
  id: "SEC008",
  version: 1,
  title: "SQL is not built by string interpolation",
  category: "security",
  severity: "high",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Finds SQL text assembled from values and passed to a database call: Prisma `$queryRawUnsafe`/`$executeRawUnsafe` with a non-literal argument, `sql.raw()`/`Prisma.raw()`/`sql.unsafe()` with a non-literal, and `.query()`/`.execute()`/`.raw()` given a template literal with `${}` or a `+` concatenation that starts with a SQL keyword. Tagged templates (`sql\\`…${x}\\``, `$queryRaw\\`…\\``) are parameterised and not reported.",
  remediation:
    "Use parameters: Prisma `$queryRaw` tagged templates or `Prisma.sql`, `pool.query('… WHERE id = $1', [id])`, Drizzle `sql` templates, or the query builder. Identifiers that cannot be parameterised (column names) must come from an allow-list.",
  applies: () => true,
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    for await (const { file, sf, lineOffset } of sourceScripts(ctx)) {
      const visit = (node: TS.Node): void => {
        if (ts.isCallExpression(node) && node.arguments[0]) {
          const { object, method } = calleeParts(ts, node);
          const arg = node.arguments[0];
          const literal = ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg);
          let what: string | undefined;
          if (method && UNSAFE_RAW.test(method) && !literal)
            what = `${method}() with a non-literal query`;
          else if (
            method &&
            object &&
            ((/^(raw)$/.test(method) && /^(sql|Prisma|knex|db)$/.test(object)) ||
              (method === "unsafe" && /^(sql|db|postgres)$/.test(object))) &&
            !literal
          )
            what = `${object}.${method}() with a non-literal`;
          else if (
            method &&
            /^(query|execute|raw|exec|run|all|get|prepare)$/.test(method) &&
            object &&
            interpolatedSql(ts, arg)
          )
            what = `${object}.${method}() with interpolated SQL`;
          if (what)
            out.push({
              message: `SQL built from values: ${what}`,
              file,
              ...position(sf, node, lineOffset),
              evidence: node.getText(sf).slice(0, 120).replace(/\s+/g, " "),
              key: `${what}|${(leftmostString(ts, arg) ?? "").slice(0, 60)}`,
            });
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return out;
  },
};

// ---------------------------------------------------------------- SEC009

const QUERY_METHOD =
  /^(find|findOne|findById|findOneAndUpdate|findOneAndDelete|findOneAndReplace|updateOne|updateMany|deleteOne|deleteMany|replaceOne|countDocuments|count|aggregate|distinct|findMany|findFirst|findUnique|findAll|findAndCountAll|destroy|update)$/;
const DB_PACKAGES = [
  "mongoose",
  "mongodb",
  "@prisma/client",
  "sequelize",
  "typeorm",
  "@mikro-orm/core",
];

export const nosqlInjection: Rule = {
  id: "SEC009",
  version: 1,
  title: "Database filters are not taken straight from the request",
  category: "security",
  severity: "high",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Projects using MongoDB, Mongoose, Prisma, Sequelize, TypeORM or MikroORM: finds query calls whose filter is `req.body`, `req.query` or `req.params` itself (or `{ where: req.body }`), which lets a client send operators such as `$ne`, `$gt` or Prisma `select`/`include`, and `$where` clauses built from non-literal values (server-side JavaScript).",
  remediation:
    "Validate the request with a schema (Zod, Valibot, class-validator) and build the filter from named fields: `User.findOne({ email: String(body.email) })`. Remove `$where`; use query operators. For Mongoose, `mongoose.set('sanitizeFilter', true)` adds a safety net.",
  applies: (ctx) =>
    hasDep(ctx, ...DB_PACKAGES) ||
    "No MongoDB, Mongoose, Prisma, Sequelize, TypeORM or MikroORM dependency",
  async check(ctx) {
    const ts = await ctx.parsers.ts();
    const out: RawFinding[] = [];
    for await (const { file, sf, lineOffset } of sourceScripts(ctx)) {
      const visit = (node: TS.Node): void => {
        if (ts.isCallExpression(node) && node.arguments[0]) {
          const { object, method } = calleeParts(ts, node);
          const arg = node.arguments[0];
          let raw = isRawRequestInput(ts, arg);
          if (!raw && ts.isObjectLiteralExpression(arg))
            for (const p of arg.properties)
              if (ts.isPropertyAssignment(p) && /^(where|filter)$/.test(p.name.getText()))
                raw = isRawRequestInput(ts, p.initializer);
          if (raw && object && method && QUERY_METHOD.test(method))
            out.push({
              message: `${object}.${method}() uses ${raw} as its filter`,
              file,
              ...position(sf, node, lineOffset),
              evidence: `${object}.${method}(${raw})`,
              key: `${object}.${method}|${raw}`,
            });
        }
        if (
          ts.isPropertyAssignment(node) &&
          node.name.getText().replace(/["']/g, "") === "$where" &&
          !ts.isStringLiteral(node.initializer) &&
          !ts.isNoSubstitutionTemplateLiteral(node.initializer)
        )
          out.push({
            message: "$where runs JavaScript on the database server with a non-literal value",
            file,
            ...position(sf, node, lineOffset),
            evidence: node.getText(sf).slice(0, 120).replace(/\s+/g, " "),
            key: `$where|${node.initializer.getText(sf).slice(0, 60)}`,
          });
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return out;
  },
};

// ---------------------------------------------------------------- SEC010

export const expressSecurityHeaders: Rule = {
  id: "SEC010",
  version: 1,
  title: "Express apps set security headers",
  category: "security",
  severity: "low",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Projects depending on `express`: reports `express()` apps when nothing in the project uses `helmet` (or `lusca`) and no code sets Content-Security-Policy or X-Content-Type-Options. Headers added by a proxy or platform are invisible to static analysis, so this is potential; rendered checks (SEC007 with --url) give served evidence.",
  remediation:
    "Add `app.use(helmet())` early in the middleware chain (and tune its CSP), or set the headers at the proxy and record that with an exception.",
  applies: (ctx) => hasDep(ctx, "express") || "No express dependency",
  async check(ctx) {
    if (hasDep(ctx, "helmet", "lusca")) return [];
    const ts = await ctx.parsers.ts();
    const apps: RawFinding[] = [];
    let headers = false;
    for await (const { file, sf, lineOffset } of sourceScripts(ctx)) {
      const text = sf.getFullText();
      if (
        /content-security-policy|x-content-type-options|from ["']helmet["']|require\(["']helmet["']\)/i.test(
          text,
        )
      )
        headers = true;
      const visit = (node: TS.Node): void => {
        if (
          ts.isCallExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === "express" &&
          node.arguments.length === 0
        )
          apps.push({
            message: "Express app without helmet or explicit security headers",
            file,
            ...position(sf, node, lineOffset),
            key: `${file}|express()`,
          });
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    return headers ? [] : apps;
  },
};

// ---------------------------------------------------------------- PRF003

interface PrismaModel {
  name: string;
  line: number;
  body: { text: string; line: number }[];
}

function prismaModels(text: string): {
  provider?: string;
  relationMode?: string;
  models: PrismaModel[];
} {
  const lines = text.split(/\r?\n/);
  const models: PrismaModel[] = [];
  let provider: string | undefined;
  let relationMode: string | undefined;
  let current: PrismaModel | undefined;
  let block: string | undefined;
  lines.forEach((raw, i) => {
    const line = raw.replace(/\/\/.*$/, "").trim();
    const open = /^(model|datasource|generator|enum|view|type)\s+(\w+)\s*\{/.exec(line);
    if (open) {
      block = open[1];
      if (open[1] === "model") current = { name: open[2] ?? "?", line: i + 1, body: [] };
      return;
    }
    if (line === "}") {
      if (current) models.push(current);
      current = undefined;
      block = undefined;
      return;
    }
    if (block === "datasource") {
      const p = /^provider\s*=\s*"([^"]+)"/.exec(line);
      if (p) provider = p[1];
      const r = /^relationMode\s*=\s*"([^"]+)"/.exec(line);
      if (r) relationMode = r[1];
    }
    if (current && line) current.body.push({ text: line, line: i + 1 });
  });
  return { ...(provider ? { provider } : {}), ...(relationMode ? { relationMode } : {}), models };
}

const list = (s: string | undefined): string[] =>
  (s ?? "")
    .split(",")
    .map((x) => x.trim().replace(/\(.*$/, ""))
    .filter(Boolean);

export const prismaForeignKeyIndexes: Rule = {
  id: "PRF003",
  version: 1,
  title: "Prisma relation fields are indexed",
  category: "performance",
  severity: "low",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    'Reads `*.prisma` schemas. For PostgreSQL, CockroachDB, SQL Server and SQLite (which do not index foreign-key columns automatically), and for any provider with `relationMode = "prisma"`, reports `@relation(fields: [...])` whose fields are not the leading columns of an `@id`, `@unique`, `@@id`, `@@unique` or `@@index`. Joins and cascading deletes on such columns scan the whole table. MySQL (InnoDB indexes foreign keys) and MongoDB are skipped.',
  remediation:
    "Add `@@index([authorId])` (matching the relation fields, in order) to the model, then create a migration. Prisma's docs on relationMode and indexes explain why.",
  applies: (ctx) =>
    ctx.files.all.some((f) => f.endsWith(".prisma")) || "No Prisma schema (*.prisma)",
  async check(ctx) {
    const out: RawFinding[] = [];
    const schemas = ctx.files.all.filter((f) => f.endsWith(".prisma"));
    const parsed = await Promise.all(
      schemas.map(async (f) => ({ file: f, ...prismaModels((await ctx.files.read(f)) ?? "") })),
    );
    // Multi-file schemas keep the datasource in one file.
    const provider = parsed.find((p) => p.provider)?.provider;
    const relationMode = parsed.find((p) => p.relationMode)?.relationMode;
    if (!provider) return { skipped: "No datasource provider found in the Prisma schema" };
    const indexed =
      relationMode === "prisma" ||
      ["postgresql", "postgres", "cockroachdb", "sqlserver", "sqlite"].includes(provider);
    if (!indexed)
      return { skipped: `Provider ${provider} indexes foreign keys itself (or has none)` };
    for (const { file, models } of parsed) {
      for (const m of models) {
        const indexes: string[][] = [];
        for (const { text } of m.body) {
          const block = /^@@(id|unique|index)\(\s*(?:fields:\s*)?\[([^\]]*)\]/.exec(text);
          if (block) indexes.push(list(block[2]));
          const field = /^(\w+)\s+\S+.*@(id|unique)\b/.exec(text);
          if (field?.[1]) indexes.push([field[1]]);
        }
        for (const { text, line } of m.body) {
          const rel = /@relation\(([^)]*)\)/.exec(text);
          const fields = list(/fields:\s*\[([^\]]*)\]/.exec(rel?.[1] ?? "")?.[1]);
          if (fields.length === 0) continue;
          const covered = indexes.some((idx) => fields.every((f, i) => idx[i] === f));
          if (!covered)
            out.push({
              message: `${m.name}.${fields.join(", ")} (relation) has no index`,
              file,
              line,
              evidence: `@@index([${fields.join(", ")}]) is missing in model ${m.name}`,
              key: `${m.name}|${fields.join(",")}`,
            });
        }
      }
    }
    return out;
  },
};
