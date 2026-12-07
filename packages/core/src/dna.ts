import {
  DNA_SCHEMA_VERSION,
  type ComponentEntry,
  Decision,
  DecisionLog,
  Dna,
  type StackSealConfig,
} from "@stackseal/contracts";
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
  const components = ctx.hasFramework("react") ? await componentInventory(ctx) : undefined;
  return Dna.parse({
    schemaVersion: DNA_SCHEMA_VERSION,
    generatedAt: now.toISOString(),
    toolVersion: VERSION,
    detected: profile,
    ...(components ? { components } : {}),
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
