import {
  DNA_SCHEMA_VERSION,
  type ComponentEntry,
  Decision,
  DecisionLog,
  Dna,
  type StackSealConfig,
} from "@stackseal/contracts";
import type * as TS from "typescript";
import {
  ROLE_FOLDERS,
  componentNaming,
  existingRoleFolder,
  librariesByRole,
  shadcnSetup,
} from "./bootstrap/stack.ts";
import { createContext } from "./engine/run.ts";
import { StackSealError } from "./errors.ts";
import { isGenerated } from "./parsers/react.ts";
import { exportedComponentProps } from "./props.ts";
import { isTestFile } from "./rules/helpers.ts";
import { readStateFile, withStateLock, writeStateFile } from "./storage.ts";
import { VERSION } from "./version.ts";

export const DECISIONS_FILE = ".stackseal/decisions.json";
export const DNA_FILE = ".stackseal/dna.json";

export async function loadDecisions(root: string): Promise<DecisionLog> {
  const text = await readStateFile(root, "decisions.json");
  if (text === undefined) return { schemaVersion: DNA_SCHEMA_VERSION, decisions: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new StackSealError("CONFIG_INVALID", `${DECISIONS_FILE} is not valid JSON`);
  }
  const parsed = DecisionLog.safeParse(raw);
  if (!parsed.success) {
    throw new StackSealError(
      "CONFIG_INVALID",
      `${DECISIONS_FILE} does not match the schema`,
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    );
  }
  return parsed.data;
}

export interface NewDecision {
  title: string;
  decision: string;
  context?: string | undefined;
  owner?: string | undefined;
  status?: Decision["status"] | undefined;
  supersedes?: string | undefined;
  today: string;
}

/** Appends a decision. Superseding marks the older one as superseded; nothing is deleted. */
export async function addDecision(root: string, input: NewDecision): Promise<Decision> {
  return withStateLock(root, "decisions", () => appendDecision(root, input));
}

async function appendDecision(root: string, input: NewDecision): Promise<Decision> {
  const log = await loadDecisions(root);
  const next = log.decisions.reduce((n, d) => Math.max(n, Number(d.id.slice(2))), 0) + 1;
  const candidate = {
    id: `D-${String(next).padStart(3, "0")}`,
    title: input.title,
    status: input.status ?? "accepted",
    date: input.today,
    decision: input.decision,
    ...(input.owner ? { owner: input.owner } : {}),
    ...(input.context ? { context: input.context } : {}),
    ...(input.supersedes ? { supersedes: input.supersedes } : {}),
  };
  const parsed = Decision.safeParse(candidate);
  if (!parsed.success)
    throw new StackSealError(
      "INVALID_ARGUMENT",
      "Invalid decision",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    );
  if (input.supersedes) {
    const old = log.decisions.find((d) => d.id === input.supersedes);
    if (!old)
      throw new StackSealError("INVALID_ARGUMENT", `No decision ${input.supersedes} to supersede`);
    old.status = "superseded";
  }
  log.decisions.push(parsed.data);
  await writeStateFile(root, "decisions.json", JSON.stringify(log, null, 2) + "\n");
  return parsed.data;
}

/** Detected facts and user-approved policy, kept separate. */
export async function buildDna(
  root: string,
  config: StackSealConfig,
  configSource: string | undefined,
  now = new Date(),
): Promise<Dna> {
  const { ctx } = await createContext(root, config);
  const profile = ctx.profile;
  const { decisions } = await loadDecisions(root);
  const components = ctx.hasFramework("react", "vue", "nuxt", "angular")
    ? await componentInventory(ctx)
    : undefined;
  const shadcn = await shadcnSetup(ctx.files);
  const ignore = [
    ".claude/",
    "docs/",
    ".github/",
    "pages/api/",
    "src/pages/api/",
    "app/api/",
    "src/app/api/",
  ];
  const folders = Object.entries(ROLE_FOLDERS).flatMap(([role, names]) => {
    const found = existingRoleFolder(ctx.files, names, ignore);
    return found ? [{ role, path: found }] : [];
  });
  const naming = componentNaming(ctx.files);
  return Dna.parse({
    schemaVersion: DNA_SCHEMA_VERSION,
    generatedAt: now.toISOString(),
    toolVersion: VERSION,
    detected: profile,
    ...(components ? { components } : {}),
    conventions: {
      libraries: librariesByRole(ctx.deps),
      ...(shadcn ? { shadcn: { uiDir: shadcn.uiDir } } : {}),
      ...(naming ? { componentNaming: naming } : {}),
      folders,
    },
    approved: {
      ...(configSource ? { source: configSource } : {}),
      profile: config.profile,
      privateRoutes: config.routes.private,
      tokenFiles: config.design.tokenFiles,
      boundaries: config.architecture.boundaries,
      exceptions: config.exceptions,
      decisions,
    },
  });
}

export async function saveDna(root: string, dna: Dna): Promise<string> {
  return writeStateFile(root, "dna.json", JSON.stringify(dna, null, 2) + "\n");
}

type Ctx = Awaited<ReturnType<typeof createContext>>["ctx"];

/** Exported components with their props and how many modules import them. */
async function componentInventory(ctx: Ctx): Promise<ComponentEntry[]> {
  const ts = await ctx.parsers.ts();
  const graph = await ctx.graph();
  const out: ComponentEntry[] = [];
  const add = (entry: ComponentEntry) => out.length < 1000 && out.push(entry);
  for (const file of ctx.files.withExtensions([".vue"])) {
    if (isTestFile(file) || /\.stories\./.test(file)) continue;
    const scripts = await ctx.parsers.scriptsOf(file);
    add({
      name: file
        .split("/")
        .pop()!
        .replace(/\.vue$/, ""),
      file,
      line: 1,
      props: scripts.length
        ? vueProps(
            ts,
            scripts.map((x) => x.sf),
          )
        : [],
      importedBy: graph.dependents.get(file)?.size ?? 0,
    });
  }
  if (ctx.hasFramework("angular"))
    for (const file of ctx.files.withExtensions([".ts"])) {
      if (file.endsWith(".d.ts") || isTestFile(file)) continue;
      const text = await ctx.files.read(file);
      if (!text?.includes("@Component(")) continue;
      const sf = (await ctx.parsers.scriptsOf(file))[0]?.sf;
      if (!sf) continue;
      for (const c of angularComponents(ts, sf))
        add({ ...c, file, importedBy: graph.dependents.get(file)?.size ?? 0 });
    }
  for (const file of ctx.files.withExtensions([".tsx", ".jsx"])) {
    if (file.endsWith(".d.ts") || isTestFile(file) || /\.stories\.[jt]sx$/.test(file)) continue;
    const text = await ctx.files.read(file);
    if (text === undefined || isGenerated(text)) continue;
    const source = (await ctx.parsers.scriptsOf(file))[0]?.sf;
    if (!source) continue;
    for (const c of exportedComponentProps(ts, source).values()) {
      out.push({
        name: c.name,
        file,
        line: c.line,
        props: c.props ? c.props.map((p) => p.name).slice(0, 200) : null,
        importedBy: graph.dependents.get(file)?.size ?? 0,
      });
      if (out.length >= 1000) return out;
    }
  }
  return out.sort((a, b) => b.importedBy - a.importedBy || a.file.localeCompare(b.file));
}

/** Prop names from `defineProps<{...}>()`, `defineProps({...})` or `defineProps([...])`; null when not literal. */
function vueProps(ts: typeof TS, sources: TS.SourceFile[]): string[] | null {
  let props: string[] | null = [];
  for (const sf of sources) {
    const visit = (n: TS.Node): void => {
      if (
        ts.isCallExpression(n) &&
        ts.isIdentifier(n.expression) &&
        n.expression.text === "defineProps"
      ) {
        const type = n.typeArguments?.[0];
        const arg = n.arguments[0];
        if (type && ts.isTypeLiteralNode(type))
          props = type.members.flatMap((m) =>
            m.name && ts.isIdentifier(m.name) ? [m.name.text] : [],
          );
        else if (arg && ts.isObjectLiteralExpression(arg))
          props = arg.properties.flatMap((p) =>
            p.name && ts.isIdentifier(p.name) ? [p.name.text] : [],
          );
        else if (arg && ts.isArrayLiteralExpression(arg))
          props = arg.elements.flatMap((e) => (ts.isStringLiteral(e) ? [e.text] : []));
        else props = null;
        return;
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return props;
}

/** `@Component` classes and their inputs (`input()`, `input.required()`, `model()`, `@Input()`). */
function angularComponents(
  ts: typeof TS,
  sf: TS.SourceFile,
): Array<{ name: string; line: number; props: string[] }> {
  const out: Array<{ name: string; line: number; props: string[] }> = [];
  for (const stmt of sf.statements) {
    if (!ts.isClassDeclaration(stmt) || !stmt.name) continue;
    const decorators = ts.canHaveDecorators(stmt) ? (ts.getDecorators(stmt) ?? []) : [];
    if (!decorators.some((d) => d.expression.getText(sf).startsWith("Component("))) continue;
    const props: string[] = [];
    for (const m of stmt.members) {
      if (!ts.isPropertyDeclaration(m) || !ts.isIdentifier(m.name)) continue;
      const init = m.initializer?.getText(sf) ?? "";
      const decorated = (ts.canHaveDecorators(m) ? (ts.getDecorators(m) ?? []) : []).some((d) =>
        d.expression.getText(sf).startsWith("Input("),
      );
      if (decorated || /^(input|input\.required|model)\s*[<(]/.test(init)) props.push(m.name.text);
    }
    out.push({
      name: stmt.name.text,
      line: sf.getLineAndCharacterOfPosition(stmt.getStart(sf)).line + 1,
      props,
    });
  }
  return out;
}
