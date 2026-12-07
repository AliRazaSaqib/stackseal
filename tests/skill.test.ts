import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderRulesDoc } from "../packages/core/src/rules/doc.ts";

const SKILL_DIR = fileURLToPath(new URL("../skills/stackseal/", import.meta.url));
const skill = readFileSync(path.join(SKILL_DIR, "SKILL.md"), "utf8");

function frontmatter(text: string): Record<string, string> {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m?.[1]) throw new Error("no frontmatter");
  const out: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([a-z-]+):\s*(.*)$/.exec(line);
    if (kv?.[1]) out[kv[1]] = kv[2] ?? "";
  }
  return out;
}

describe("Agent Skill package", () => {
  const fm = frontmatter(skill);

  it("has spec-valid frontmatter (agentskills.io)", () => {
    expect(fm.name).toBe("stackseal");
    expect(fm.name).toBe(path.basename(SKILL_DIR));
    expect(fm.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect((fm.name ?? "").length).toBeLessThanOrEqual(64);
    expect(fm.name).not.toMatch(/claude|anthropic/);
    expect((fm.description ?? "").length).toBeGreaterThan(50);
    expect((fm.description ?? "").length).toBeLessThanOrEqual(1024);
    expect(fm.description).not.toMatch(/<[a-z]/i);
    expect((fm.compatibility ?? "").length).toBeLessThanOrEqual(500);
    expect(fm).not.toHaveProperty("version");
    expect(fm).not.toHaveProperty("allowed-tools");
  });

  it("keeps SKILL.md small", () => {
    expect(skill.split("\n").length).toBeLessThan(500);
    expect(skill.length).toBeLessThan(20_000);
  });

  it("only links to files inside the skill that exist (installed copies must resolve)", () => {
    const links = [...skill.matchAll(/\]\(([^)#]+)\)/g)]
      .map((m) => m[1] as string)
      .filter((l) => !/^https?:/.test(l));
    expect(links.length).toBeGreaterThan(5);
    for (const l of links) {
      expect(l.startsWith("/") || l.startsWith("..")).toBe(false);
      expect(existsSync(path.join(SKILL_DIR, l)), l).toBe(true);
    }
    for (const ref of readdirSync(path.join(SKILL_DIR, "references"))) {
      expect(skill.includes(`references/${ref}`), `unlinked reference ${ref}`).toBe(true);
    }
    for (const ref of readdirSync(path.join(SKILL_DIR, "references"))) {
      const text = readFileSync(path.join(SKILL_DIR, "references", ref), "utf8");
      for (const m of text.matchAll(/\]\(([^)#]+)\)/g)) {
        const l = m[1] as string;
        if (/^https?:/.test(l)) continue;
        expect(existsSync(path.join(SKILL_DIR, "references", l)), `${ref} -> ${l}`).toBe(true);
      }
    }
  });

  it("long references have a table of contents", () => {
    for (const ref of readdirSync(path.join(SKILL_DIR, "references"))) {
      const text = readFileSync(path.join(SKILL_DIR, "references", ref), "utf8");
      if (text.split("\n").length > 100 && ref !== "rules.md")
        expect(text, ref).toMatch(/## Contents/);
    }
  });

  it("ships a generated rule catalogue that is up to date", () => {
    expect(readFileSync(path.join(SKILL_DIR, "references/rules.md"), "utf8")).toBe(
      renderRulesDoc(),
    );
  });

  it("example config in assets is valid", async () => {
    const { StackSealConfig } = await import("../packages/contracts/src/index.ts");
    const raw = JSON.parse(
      readFileSync(path.join(SKILL_DIR, "assets/stackseal.config.example.json"), "utf8"),
    ) as unknown;
    expect(StackSealConfig.safeParse(raw).success).toBe(true);
  });
});
