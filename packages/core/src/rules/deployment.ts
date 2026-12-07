import type { RawFinding, Rule, RuleContext } from "../engine/types.ts";
import { basename, posixDirname as dirname } from "../paths.ts";
import { PLACEHOLDER } from "./helpers.ts";

/**
 * Container and deployment rules (spec §13). Dockerfiles are parsed as text;
 * nothing is built or pulled. Base images can change USER and other defaults,
 * so anything that depends on the image is reported as potential.
 */

const DOCKERFILE = /(^|\/)(Dockerfile|Containerfile)(\.[\w.-]+)?$|\.dockerfile$/i;

interface Instruction {
  op: string;
  args: string;
  line: number;
  stage: number;
}

interface Stage {
  image: string;
  name: string | undefined;
  line: number;
}

/** Joins `\` continuations, drops comments and parser directives. */
export function parseDockerfile(text: string): { instructions: Instruction[]; stages: Stage[] } {
  const instructions: Instruction[] = [];
  const stages: Stage[] = [];
  const lines = text.split(/\r?\n/);
  let buf = "";
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    if (buf === "" && /^\s*#/.test(raw)) continue;
    if (buf === "") start = i + 1;
    const continued = /\\\s*$/.test(raw);
    buf += (buf ? " " : "") + raw.replace(/\\\s*$/, "").trim();
    if (continued) continue;
    const m = /^(\w+)\s*(.*)$/.exec(buf.trim());
    buf = "";
    if (!m) continue;
    const op = (m[1] ?? "").toUpperCase();
    const args = (m[2] ?? "").trim();
    if (op === "FROM") {
      const parts = args.split(/\s+/).filter((p) => !p.startsWith("--"));
      const as = parts.findIndex((p) => p.toLowerCase() === "as");
      stages.push({
        image: parts[0] ?? "",
        name: as >= 0 ? parts[as + 1]?.toLowerCase() : undefined,
        line: start,
      });
    }
    instructions.push({ op, args, line: start, stage: Math.max(0, stages.length - 1) });
  }
  return { instructions, stages };
}

async function dockerfiles(
  ctx: RuleContext,
): Promise<{ file: string; text: string; parsed: ReturnType<typeof parseDockerfile> }[]> {
  const out = [];
  for (const file of ctx.files.all.filter((f) => DOCKERFILE.test(f))) {
    const text = await ctx.files.read(file);
    if (text !== undefined) out.push({ file, text, parsed: parseDockerfile(text) });
  }
  return out;
}

const hasDockerfile = (ctx: RuleContext): true | string =>
  ctx.files.all.some((f) => DOCKERFILE.test(f)) || "No Dockerfile or Containerfile";

// ---------------------------------------------------------------- SEC011

const NONROOT_IMAGE = /nonroot|non-root|unprivileged|rootless|cgr\.dev\/chainguard/i;

export const containerUser: Rule = {
  id: "SEC011",
  version: 1,
  title: "Containers run as a non-root user",
  category: "security",
  severity: "medium",
  confidence: "potential",
  evidenceKind: "static",
  description:
    "Reads Dockerfiles. Reports the final stage when it ends as root: `USER root` or `USER 0` (confirmed), or no USER instruction at all (potential: the base image may set one). Images whose name says nonroot/unprivileged (distroless :nonroot, Chainguard, nginx-unprivileged) are accepted.",
  remediation:
    "Add a user and switch to it in the final stage: `USER node` on official Node images, or `RUN addgroup -S app && adduser -S app -G app` then `USER app`. Keep files the app does not write owned by root.",
  applies: hasDockerfile,
  async check(ctx) {
    const out: RawFinding[] = [];
    for (const { file, parsed } of await dockerfiles(ctx)) {
      const last = parsed.stages.length - 1;
      const stage = parsed.stages[last];
      if (!stage) continue;
      const users = parsed.instructions.filter((i) => i.stage === last && i.op === "USER");
      const final = users.at(-1);
      const user = final?.args.split(/[\s:]/)[0];
      if (final && (user === "root" || user === "0"))
        out.push({
          message: `Final stage switches back to ${user}`,
          file,
          line: final.line,
          evidence: `USER ${final.args}`,
          key: `${file}|USER root`,
          confidence: "confirmed",
        });
      else if (!final && !NONROOT_IMAGE.test(stage.image))
        out.push({
          message: `Final stage (${stage.image}) has no USER instruction: the container probably runs as root`,
          file,
          line: stage.line,
          evidence: `FROM ${stage.image}`,
          key: `${file}|no USER`,
        });
    }
    return out;
  },
};

// ---------------------------------------------------------------- SEC012

const SECRET_NAME =
  /(SECRET|PASSWORD|PASSWD|PRIVATE_?KEY|TOKEN|API_?KEY|ACCESS_?KEY|CREDENTIAL|DATABASE_URL|DB_URL|CONNECTION_STRING)/i;

/** `ENV A=1 B=2` and legacy `ENV A 1`. */
function envPairs(args: string): { name: string; value: string }[] {
  if (!args.includes("=")) {
    const [name, ...rest] = args.split(/\s+/);
    return name ? [{ name, value: rest.join(" ") }] : [];
  }
  const out: { name: string; value: string }[] = [];
  for (const m of args.matchAll(/([A-Za-z_][\w.-]*)=("(?:[^"\\]|\\.)*"|'[^']*'|\S*)/g))
    out.push({ name: m[1] ?? "", value: (m[2] ?? "").replace(/^["']|["']$/g, "") });
  return out;
}

export const containerSecrets: Rule = {
  id: "SEC012",
  version: 1,
  title: "No secrets are baked into container images",
  category: "security",
  severity: "high",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Reads Dockerfiles: ENV with a secret-looking name and a literal value (high, confirmed), ENV set from a build argument with a secret-looking name, and ARG with a secret-looking name (medium, potential: build args stay in the image history), `COPY`/`ADD` of `.env` files (high, confirmed), and `COPY . .` with no .dockerignore excluding `.env` next to the Dockerfile (medium, potential). Values are never shown.",
  remediation:
    "Pass secrets at run time (platform secrets, `docker run --env-file` outside the image) or at build time with `RUN --mount=type=secret,id=...`. Add a .dockerignore that excludes `.env*`, `.git` and `node_modules`. Rotate any secret that was baked into a pushed image.",
  applies: hasDockerfile,
  async check(ctx) {
    const out: RawFinding[] = [];
    for (const { file, parsed } of await dockerfiles(ctx)) {
      const dir = dirname(file);
      const ignoreFile = `${dir ? `${dir}/` : ""}.dockerignore`;
      // BuildKit prefers <Dockerfile>.dockerignore next to the Dockerfile.
      const ignore =
        (await ctx.files.read(`${file}.dockerignore`)) ?? (await ctx.files.read(ignoreFile));
      for (const ins of parsed.instructions) {
        if (ins.op === "ENV")
          for (const { name, value } of envPairs(ins.args)) {
            if (!SECRET_NAME.test(name) || value === "") continue;
            const fromArg = /^\$\{?\w+\}?$/.test(value);
            if (!fromArg && PLACEHOLDER.test(value)) continue;
            out.push({
              message: fromArg
                ? `ENV ${name} copies a build argument into the image environment`
                : `ENV ${name} sets a secret-looking value in the image`,
              file,
              line: ins.line,
              evidence: `ENV ${name}=… (value not shown)`,
              key: `${file}|ENV|${name}`,
              ...(fromArg ? { severity: "medium" as const, confidence: "potential" as const } : {}),
            });
          }
        if (ins.op === "ARG") {
          const name = ins.args.split("=")[0]?.trim() ?? "";
          if (SECRET_NAME.test(name))
            out.push({
              message: `ARG ${name} passes a secret as a build argument (kept in the image history)`,
              file,
              line: ins.line,
              evidence: `ARG ${name}`,
              key: `${file}|ARG|${name}`,
              severity: "medium",
              confidence: "potential",
            });
        }
        if (ins.op === "COPY" || ins.op === "ADD") {
          const parts = ins.args.split(/\s+/).filter((p) => !p.startsWith("--"));
          const sources = parts.slice(0, -1);
          const env = sources.find(
            (s) => /(^|\/)\.env(\.|$)/.test(s) && !/\.(example|sample|template)$/.test(s),
          );
          if (env)
            out.push({
              message: `${ins.op} copies ${env} into the image`,
              file,
              line: ins.line,
              evidence: `${ins.op} ${env} …`,
              key: `${file}|COPY|${env}`,
            });
          const fromStage = ins.args.includes("--from=");
          if (
            !fromStage &&
            sources.includes(".") &&
            !(ignore && /^\s*(\*\*\/)?\.env/m.test(ignore))
          )
            out.push({
              message: ignore
                ? `${ins.op} . copies the build context, and ${basename(ignoreFile)} does not exclude .env files`
                : `${ins.op} . copies the whole build context and there is no .dockerignore`,
              file,
              line: ins.line,
              evidence: `${ins.op} ${ins.args}`,
              key: `${file}|COPY .`,
              severity: "medium",
              confidence: "potential",
            });
        }
      }
    }
    return out;
  },
};

// ---------------------------------------------------------------- DEP003

export const containerPinning: Rule = {
  id: "DEP003",
  version: 1,
  title: "Container images and downloads are pinned",
  category: "dependency",
  severity: "low",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Reads Dockerfiles: base images with no tag or `:latest` (builds change silently), `ADD` of a remote URL without `--checksum` (medium), and `RUN` piping curl or wget into a shell (medium, potential). Earlier build stages, `scratch` and images chosen through build arguments are not reported.",
  remediation:
    "Pin a version tag, ideally with a digest (`node:24.12-alpine@sha256:…`) and let Dependabot or Renovate update it. Download with `ADD --checksum=sha256:…` or fetch and verify a checksum before running anything.",
  applies: hasDockerfile,
  async check(ctx) {
    const out: RawFinding[] = [];
    for (const { file, parsed } of await dockerfiles(ctx)) {
      const names = new Set<string>();
      for (const s of parsed.stages) {
        const image = s.image;
        const ref = image.toLowerCase();
        if (!(
          ref === "scratch" ||
          names.has(ref) ||
          image.includes("$") ||
          image.includes("@sha256:")
        )) {
          const last = image.split("/").at(-1) ?? image;
          const tag = last.includes(":") ? last.split(":")[1] : undefined;
          if (!tag || tag === "latest")
            out.push({
              message: `Base image ${image} is ${tag ? "tagged latest" : "not pinned to a version"}`,
              file,
              line: s.line,
              evidence: `FROM ${image}`,
              key: `${file}|FROM|${image}`,
            });
        }
        if (s.name) names.add(s.name);
      }
      for (const ins of parsed.instructions) {
        if (ins.op === "ADD" && /\bhttps?:\/\//i.test(ins.args) && !/--checksum=/.test(ins.args))
          out.push({
            message: "ADD downloads a remote file without --checksum",
            file,
            line: ins.line,
            evidence: `ADD ${ins.args.slice(0, 100)}`,
            key: `${file}|ADD|${ins.args.slice(0, 100)}`,
            severity: "medium",
          });
        if (
          ins.op === "RUN" &&
          /\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/.test(ins.args)
        )
          out.push({
            message: "RUN pipes a download straight into a shell",
            file,
            line: ins.line,
            evidence: ins.args.slice(0, 120),
            key: `${file}|curl-sh|${ins.args.slice(0, 80)}`,
            severity: "medium",
            confidence: "potential",
          });
      }
    }
    return out.sort(
      (a, b) => (a.file ?? "").localeCompare(b.file ?? "") || (a.line ?? 0) - (b.line ?? 0),
    );
  },
};

// ---------------------------------------------------------------- ARC008

const APP_LAYOUT = /^(src\/)?app\/(.*\/)?layout\.[jt]sx?$/;
const APP_ERROR = /^(src\/)?app\/(.*\/)?(error|global-error)\.[jt]sx?$/;

export const appRouterErrorBoundary: Rule = {
  id: "ARC008",
  version: 1,
  title: "The App Router has an error boundary",
  category: "architecture",
  severity: "low",
  confidence: "confirmed",
  evidenceKind: "static",
  description:
    "Next.js App Router projects: reports when no `error.tsx` or `global-error.tsx` exists anywhere under `app/`. Without one, an exception thrown while rendering replaces the page with Next.js's generic error screen, and nothing reports it to your error tracker.",
  remediation:
    "Add `app/error.tsx` (a Client Component receiving `error` and `reset`) and, for errors in the root layout, `app/global-error.tsx`. Report the error to your tracker in an effect and show a way to retry.",
  applies: (ctx) =>
    (ctx.hasFramework("nextjs") && ctx.files.all.some((f) => APP_LAYOUT.test(f))) ||
    "Not a Next.js App Router project",
  async check(ctx) {
    if (ctx.files.all.some((f) => APP_ERROR.test(f))) return [];
    const layout = ctx.files.all
      .filter((f) => APP_LAYOUT.test(f))
      .sort((a, b) => a.length - b.length)[0];
    return [
      {
        message:
          "No error.tsx or global-error.tsx under app/: render errors show the generic Next.js error screen",
        file: layout,
        key: "no-error-boundary",
      },
    ];
  },
};
