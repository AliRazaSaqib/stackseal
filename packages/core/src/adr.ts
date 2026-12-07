import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { StackSealError } from "./errors.ts";

/**
 * Architecture decision records as Markdown files (spec §10), in the
 * `# ADR NNNN: title` / `Status: <status> · <date>` format StackSeal uses for
 * itself. StackSeal never accepts a decision on its own: `new` always writes
 * `proposed`, and only an explicit `status` command changes it.
 */

export const ADR_STATUSES = ["proposed", "accepted", "deprecated", "superseded"] as const;
export type AdrStatus = (typeof ADR_STATUSES)[number];
export const DEFAULT_ADR_DIR = "docs/adr";

export interface AdrEntry {
  number: number;
  title: string;
  status: AdrStatus | "unknown";
  date: string | undefined;
  file: string;
  supersededBy?: number | undefined;
}

const FILE = /^(\d{4})-[a-z0-9-]+\.md$/;
const HEADING = /^# ADR (\d{4}): (.+)$/m;
/** Status line; anything after the known parts (` · research: ...`) is kept as a note. */
const STATUS =
  /^Status: ([a-z]+)(?: · (\d{4}-\d{2}-\d{2}))?(?: · superseded by ADR (\d{4}))?((?: · [^\n]*)?)[ \t]*$/m;

function safeDir(root: string, dir: string): string {
  const norm = path.posix.normalize(dir.split(path.sep).join("/"));
  if (norm.startsWith("..") || path.posix.isAbsolute(norm) || norm === ".")
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `ADR directory must be a relative path inside the project (got ${JSON.stringify(dir)})`,
    );
  return path.join(root, ...norm.split("/"));
}

function slug(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/g, "") || "decision"
  );
}

/** One line, no Markdown structure: titles end up in a heading. */
function cleanTitle(title: string): string {
  const t = title
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length < 3 || t.length > 200)
    throw new StackSealError("INVALID_ARGUMENT", "ADR title must be 3 to 200 characters");
  return t.replace(/^#+\s*/, "");
}

export async function listAdrs(root: string, dir = DEFAULT_ADR_DIR): Promise<AdrEntry[]> {
  const abs = safeDir(root, dir);
  let names: string[];
  try {
    names = await readdir(abs);
  } catch {
    return [];
  }
  const out: AdrEntry[] = [];
  for (const name of names.filter((n) => FILE.test(n)).sort()) {
    const text = (await readFile(path.join(abs, name), "utf8")).slice(0, 4096);
    const heading = HEADING.exec(text);
    const status = STATUS.exec(text);
    const s = status?.[1];
    out.push({
      number: Number(name.slice(0, 4)),
      title: heading?.[2]?.trim() ?? name,
      status: s && (ADR_STATUSES as readonly string[]).includes(s) ? (s as AdrStatus) : "unknown",
      date: status?.[2],
      file: path.posix.join(dir.split(path.sep).join("/"), name),
      ...(status?.[3] ? { supersededBy: Number(status[3]) } : {}),
    });
  }
  return out;
}

async function atomicWrite(file: string, content: string, exclusive: boolean): Promise<void> {
  if (exclusive) {
    await writeFile(file, content, { encoding: "utf8", flag: "wx" });
    return;
  }
  const tmp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, content, { encoding: "utf8", flag: "wx" });
  await rename(tmp, file);
}

export interface NewAdr {
  title: string;
  today: string;
  dir?: string | undefined;
  /** Optional context paragraph; the rest of the template is left for a human. */
  context?: string | undefined;
}

/** Creates the next numbered ADR as `proposed`. Never overwrites a file. */
export async function createAdr(root: string, input: NewAdr): Promise<AdrEntry> {
  const dir = input.dir ?? DEFAULT_ADR_DIR;
  const title = cleanTitle(input.title);
  const abs = safeDir(root, dir);
  await mkdir(abs, { recursive: true });
  const existing = await listAdrs(root, dir);
  const number = existing.reduce((n, a) => Math.max(n, a.number), 0) + 1;
  if (number > 9999) throw new StackSealError("INVALID_ARGUMENT", "ADR numbers are exhausted");
  const id = String(number).padStart(4, "0");
  const name = `${id}-${slug(title)}.md`;
  const context = input.context?.replace(/\r\n/g, "\n").trim();
  const body = [
    `# ADR ${id}: ${title}`,
    "",
    `Status: proposed · ${input.today}`,
    "",
    "## Context",
    "",
    context || "What problem does this decide, and what constraints apply?",
    "",
    "## Decision",
    "",
    "What was decided. Name the components, packages or boundaries it applies to.",
    "",
    "## Alternatives considered",
    "",
    "- Option, and why it was not chosen.",
    "",
    "## Consequences",
    "",
    "What becomes easier, what becomes harder, and how StackSeal can check it (rule, boundary, exception).",
    "",
  ].join("\n");
  await atomicWrite(path.join(abs, name), body, true);
  return {
    number,
    title,
    status: "proposed",
    date: input.today,
    file: path.posix.join(dir.split(path.sep).join("/"), name),
  };
}

/** Changes an ADR's status line. Superseding needs the replacing ADR number. */
export async function setAdrStatus(
  root: string,
  number: number,
  status: AdrStatus,
  options: { today: string; dir?: string | undefined; supersededBy?: number | undefined },
): Promise<AdrEntry> {
  const dir = options.dir ?? DEFAULT_ADR_DIR;
  const all = await listAdrs(root, dir);
  const adr = all.find((a) => a.number === number);
  if (!adr) throw new StackSealError("INVALID_ARGUMENT", `No ADR ${number} in ${dir}`);
  if (status === "superseded") {
    if (options.supersededBy === undefined)
      throw new StackSealError("INVALID_ARGUMENT", "superseded needs --by <ADR number>");
    if (options.supersededBy === number || !all.some((a) => a.number === options.supersededBy))
      throw new StackSealError(
        "INVALID_ARGUMENT",
        `ADR ${options.supersededBy} does not exist (or is the same ADR)`,
      );
  }
  const file = path.join(root, ...adr.file.split("/"));
  const text = await readFile(file, "utf8");
  const note = STATUS.exec(text)?.[4] ?? "";
  const line =
    `Status: ${status} · ${options.today}` +
    (status === "superseded"
      ? ` · superseded by ADR ${String(options.supersededBy).padStart(4, "0")}`
      : "") +
    note;
  const next = STATUS.test(text)
    ? text.replace(STATUS, line)
    : text.replace(HEADING, (h) => `${h}\n\n${line}`);
  await atomicWrite(file, next, false);
  return {
    ...adr,
    status,
    date: options.today,
    ...(status === "superseded" ? { supersededBy: options.supersededBy } : {}),
  };
}
