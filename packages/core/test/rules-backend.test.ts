import { describe, expect, it } from "vitest";
import { parseDockerfile } from "../src/rules/deployment.ts";
import { NEXT_PKG, REACT_PKG, runRule } from "./helpers.ts";

const NODE_PKG = (deps: Record<string, string> = {}) =>
  JSON.stringify({ name: "api", dependencies: { express: "5.0.0", ...deps } });

const messages = async (files: Record<string, string>, id: string) =>
  (await runRule(files, id)).findings.map((f) => f.message);

describe("PRV001 sensitive data in logs", () => {
  it("reports credentials, tokens, headers and request bodies passed to loggers", async () => {
    const m = await messages(
      {
        "package.json": NODE_PKG(),
        "src/auth.ts": [
          "export function login(req, user, password) {",
          "  console.log('login', user.email, password);",
          "  logger.info({ token: session.accessToken });",
          "  req.log.debug(req.headers);",
          "  console.error(`failed for ${user.password}`);",
          "  logger.warn(req.body);",
          "  console.log(headers['authorization']);",
          "}",
        ].join("\n"),
      },
      "PRV001",
    );
    expect(m).toEqual([
      "console.log() logs password",
      "logger.info() logs session.accessToken",
      "req.log.debug() logs req.headers",
      "console.error() logs user.password",
      "logger.warn() logs req.body",
      "console.log() logs headers['authorization']",
    ]);
  });

  it("ignores messages, presence checks, lengths, masked values and look-alike names", async () => {
    const m = await messages(
      {
        "package.json": NODE_PKG(),
        "src/ok.ts": [
          "export function f(password, token, tokenCount, passwordStrength) {",
          "  console.log('invalid password for user', userId);",
          "  console.log('has token:', !!token, typeof password, password.length);",
          "  logger.info({ token: mask(token), tokenCount, passwordStrength });",
          "  console.log(redact(req.headers));",
          "  console.log(Boolean(token));",
          "  analytics.track(password);",
          "}",
        ].join("\n"),
        "src/auth.test.ts": "console.log(password);\n",
      },
      "PRV001",
    );
    expect(m).toEqual([]);
  });
});

describe("SEC008 SQL injection", () => {
  it("reports interpolated SQL and unsafe raw calls", async () => {
    const m = await messages(
      {
        "package.json": NODE_PKG({ pg: "8.0.0" }),
        "src/db.ts": [
          "export async function q(id, sort, name) {",
          "  await pool.query(`SELECT * FROM users WHERE id = ${id}`);",
          "  await prisma.$queryRawUnsafe(`SELECT * FROM t ORDER BY ${sort}`);",
          "  await db.execute('DELETE FROM sessions WHERE user = ' + id);",
          "  await knex.raw(`select ${name}`);",
          "  await sql.unsafe(query);",
          "}",
        ].join("\n"),
      },
      "SEC008",
    );
    expect(m).toEqual([
      "SQL built from values: pool.query() with interpolated SQL",
      "SQL built from values: $queryRawUnsafe() with a non-literal query",
      "SQL built from values: db.execute() with interpolated SQL",
      "SQL built from values: knex.raw() with a non-literal",
      "SQL built from values: sql.unsafe() with a non-literal",
    ]);
  });

  it("accepts parameters, tagged templates, literals and non-SQL templates", async () => {
    const m = await messages(
      {
        "package.json": NODE_PKG({ pg: "8.0.0" }),
        "src/db.ts": [
          "export async function q(id, path) {",
          "  await pool.query('SELECT * FROM users WHERE id = $1', [id]);",
          "  await prisma.$queryRaw`SELECT * FROM users WHERE id = ${id}`;",
          "  await db.execute(sql`DELETE FROM t WHERE id = ${id}`);",
          "  await prisma.$queryRawUnsafe('SELECT 1');",
          "  await client.query(`users/${id}/profile`);",
          "  await router.get(`/api/${path}`);",
          "}",
        ].join("\n"),
      },
      "SEC008",
    );
    expect(m).toEqual([]);
  });
});

describe("SEC009 NoSQL injection", () => {
  it("reports raw request objects used as filters and $where with values", async () => {
    const m = await messages(
      {
        "package.json": NODE_PKG({ mongoose: "8.0.0" }),
        "src/users.ts": [
          "export async function h(req) {",
          "  await User.findOne(req.body);",
          "  await db.collection('u').find(req.query).toArray();",
          "  await User.findAll({ where: req.query });",
          "  await User.find({ $where: 'this.age > ' + req.query.age });",
          "}",
        ].join("\n"),
      },
      "SEC009",
    );
    expect(m).toEqual([
      "User.findOne() uses req.body as its filter",
      "db.collection('u').find() uses req.query as its filter",
      "User.findAll() uses req.query as its filter",
      "$where runs JavaScript on the database server with a non-literal value",
    ]);
  });

  it("accepts named fields and does not apply without a database library", async () => {
    expect(
      await messages(
        {
          "package.json": NODE_PKG({ mongoose: "8.0.0" }),
          "src/users.ts":
            "export const h = (req) => User.findOne({ email: String(req.body.email) });\n",
        },
        "SEC009",
      ),
    ).toEqual([]);
    expect((await runRule({ "package.json": NODE_PKG() }, "SEC009")).status).toBe("not_applicable");
  });
});

describe("SEC010 Express security headers", () => {
  const app = "import express from 'express';\nconst app = express();\napp.listen(3000);\n";
  it("reports express() without helmet", async () => {
    expect(await messages({ "package.json": NODE_PKG(), "src/server.ts": app }, "SEC010")).toEqual([
      "Express app without helmet or explicit security headers",
    ]);
  });
  it("accepts helmet or explicit headers", async () => {
    expect(
      await messages(
        { "package.json": NODE_PKG({ helmet: "8.0.0" }), "src/server.ts": app },
        "SEC010",
      ),
    ).toEqual([]);
    expect(
      await messages(
        {
          "package.json": NODE_PKG(),
          "src/server.ts":
            app + "app.use((q, s, n) => { s.set('X-Content-Type-Options', 'nosniff'); n(); });\n",
        },
        "SEC010",
      ),
    ).toEqual([]);
  });
});

describe("PRF003 Prisma relation indexes", () => {
  const schema = (provider: string, extra = "") => `datasource db {
  provider = "${provider}"
  url      = env("DATABASE_URL")
  ${extra}
}

model User {
  id    Int    @id
  posts Post[]
}

model Post {
  id       Int  @id
  author   User @relation(fields: [authorId], references: [id])
  authorId Int
  editor   User @relation("ed", fields: [editorId], references: [id])
  editorId Int
  @@index([editorId, id])
}
`;
  it("reports unindexed relation fields on PostgreSQL", async () => {
    const r = await runRule(
      { "package.json": REACT_PKG, "prisma/schema.prisma": schema("postgresql") },
      "PRF003",
    );
    expect(r.findings.map((f) => [f.message, f.location?.line])).toEqual([
      ["Post.authorId (relation) has no index", 14],
    ]);
  });
  it("skips MySQL but not relationMode prisma", async () => {
    expect(
      (
        await runRule(
          { "package.json": REACT_PKG, "prisma/schema.prisma": schema("mysql") },
          "PRF003",
        )
      ).status,
    ).toBe("skipped");
    const r = await runRule(
      {
        "package.json": REACT_PKG,
        "prisma/schema.prisma": schema("mysql", 'relationMode = "prisma"'),
      },
      "PRF003",
    );
    expect(r.findings).toHaveLength(1);
  });
});

describe("Dockerfile rules", () => {
  it("parses continuations, comments and stages", () => {
    const p = parseDockerfile(
      "# syntax=docker/dockerfile:1\nFROM node:24 AS build\nRUN npm ci \\\n  && npm run build\nFROM gcr.io/distroless/nodejs24:nonroot\nCOPY --from=build /app /app\n",
    );
    expect(p.stages.map((s) => [s.image, s.name])).toEqual([
      ["node:24", "build"],
      ["gcr.io/distroless/nodejs24:nonroot", undefined],
    ]);
    expect(p.instructions.map((i) => [i.op, i.line, i.stage])).toEqual([
      ["FROM", 2, 0],
      ["RUN", 3, 0],
      ["FROM", 5, 1],
      ["COPY", 6, 1],
    ]);
  });

  const bad = [
    "FROM node:latest AS build",
    "ARG NPM_TOKEN",
    "ENV API_KEY=sk_live_abcdef123456",
    "ENV DATABASE_URL=$DB",
    "ADD https://example.com/tool.tar.gz /opt/",
    "RUN curl -fsSL https://get.example.com | sh",
    "COPY . .",
    "COPY .env /app/.env",
    "FROM node",
    "USER root",
  ].join("\n");

  it("SEC011 reports root in the final stage", async () => {
    const r = await runRule({ "package.json": REACT_PKG, Dockerfile: bad }, "SEC011");
    expect(r.findings.map((f) => [f.message, f.confidence])).toEqual([
      ["Final stage switches back to root", "confirmed"],
    ]);
    const missing = await runRule(
      { "package.json": REACT_PKG, Dockerfile: "FROM node:24-alpine\nCMD node x\n" },
      "SEC011",
    );
    expect(missing.findings.map((f) => f.confidence)).toEqual(["potential"]);
  });

  it("SEC012 reports secrets in ENV, ARG, copied .env files and unfiltered COPY", async () => {
    const r = await runRule({ "package.json": REACT_PKG, Dockerfile: bad }, "SEC012");
    expect(r.findings.map((f) => [f.message, f.severity])).toEqual([
      ["ARG NPM_TOKEN passes a secret as a build argument (kept in the image history)", "medium"],
      ["ENV API_KEY sets a secret-looking value in the image", "high"],
      ["ENV DATABASE_URL copies a build argument into the image environment", "medium"],
      ["COPY . copies the whole build context and there is no .dockerignore", "medium"],
      ["COPY copies .env into the image", "high"],
    ]);
    expect(JSON.stringify(r)).not.toContain("sk_live_abcdef123456");
  });

  it("DEP003 reports unpinned images, unchecked downloads and curl | sh", async () => {
    const r = await runRule({ "package.json": REACT_PKG, Dockerfile: bad }, "DEP003");
    expect(r.findings.map((f) => f.message)).toEqual([
      "Base image node:latest is tagged latest",
      "ADD downloads a remote file without --checksum",
      "RUN pipes a download straight into a shell",
      "Base image node is not pinned to a version",
    ]);
  });

  it("accepts a hardened multi-stage Dockerfile", async () => {
    const good = [
      "FROM node:24.12-alpine@sha256:" + "a".repeat(64) + " AS deps",
      "RUN --mount=type=secret,id=npm npm ci",
      "FROM deps AS build",
      "COPY . .",
      "ARG NODE_ENV=production",
      "ENV PORT=3000 NEXT_TELEMETRY_DISABLED=1",
      "FROM gcr.io/distroless/nodejs24-debian12:nonroot",
      "COPY --from=build /app /app",
    ].join("\n");
    const files = {
      "package.json": REACT_PKG,
      Dockerfile: good,
      ".dockerignore": "node_modules\n.git\n.env*\n",
    };
    for (const id of ["SEC011", "SEC012", "DEP003"])
      expect((await runRule(files, id)).findings.map((f) => f.message)).toEqual([]);
  });
});

describe("ARC008 App Router error boundary", () => {
  const layout =
    "export default function L({ children }) { return <html><body>{children}</body></html>; }\n";
  it("reports App Router apps without error.tsx", async () => {
    const r = await runRule(
      {
        "package.json": NEXT_PKG,
        "app/layout.tsx": layout,
        "app/page.tsx": "export default () => null;\n",
      },
      "ARC008",
    );
    expect(r.findings.map((f) => f.location?.file)).toEqual(["app/layout.tsx"]);
  });
  it("accepts a nested error.tsx and does not apply to the Pages Router", async () => {
    const ok = await runRule(
      {
        "package.json": NEXT_PKG,
        "src/app/layout.tsx": layout,
        "src/app/(shop)/error.tsx": "'use client';\nexport default () => null;\n",
      },
      "ARC008",
    );
    expect(ok.findings).toEqual([]);
    expect(
      (
        await runRule(
          { "package.json": NEXT_PKG, "pages/index.tsx": "export default () => null;\n" },
          "ARC008",
        )
      ).status,
    ).toBe("not_applicable");
  });
});
