import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DNA_SCHEMA_VERSION,
  Decision,
  DecisionLog,
  Dna,
  type StackSealConfig,
} from "@stackseal/contracts";
import { ProjectFiles } from "./fs/files.ts";
import { detectProject } from "./detect/detect.ts";
import { StackSealError } from "./errors.ts";
import { VERSION } from "./version.ts";

export const DECISIONS_FILE = ".stackseal/decisions.json";
export const DNA_FILE = ".stackseal/dna.json";

export async function loadDecisions(root: string): Promise<DecisionLog> {
  let text: string;
  try {
    text = await readFile(path.join(root, DECISIONS_FILE), "utf8");
  } catch {
    return { schemaVersion: DNA_SCHEMA_VERSION, decisions: [] };
  }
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
  await mkdir(path.join(root, ".stackseal"), { recursive: true });
  await writeFile(path.join(root, DECISIONS_FILE), JSON.stringify(log, null, 2) + "\n", "utf8");
  return parsed.data;
}

/** Detected facts and user-approved policy, kept separate. */
export async function buildDna(
  root: string,
  config: StackSealConfig,
  configSource: string | undefined,
  now = new Date(),
): Promise<Dna> {
  const { profile } = await detectProject(
    root,
    await ProjectFiles.scan(root, { include: config.include, exclude: config.exclude }),
  );
  const { decisions } = await loadDecisions(root);
  return Dna.parse({
    schemaVersion: DNA_SCHEMA_VERSION,
    generatedAt: now.toISOString(),
    toolVersion: VERSION,
    detected: profile,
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
  await mkdir(path.join(root, ".stackseal"), { recursive: true });
  await writeFile(path.join(root, DNA_FILE), JSON.stringify(dna, null, 2) + "\n", "utf8");
  return DNA_FILE;
}
