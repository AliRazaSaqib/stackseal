import type { Framework } from "@stackseal/contracts";

/**
 * A short engineering policy for the coding agent's project instruction file.
 * It is appended between markers, never replacing what is there, and skipped
 * when the markers already exist.
 *
 * Claude Code reads CLAUDE.md, and reads AGENTS.md only when no CLAUDE.md exists
 * unless CLAUDE.md imports it with `@AGENTS.md`. Codex, Cursor and GitHub Copilot
 * read AGENTS.md. (code.claude.com/docs/en/memory, checked 2026-12-08)
 */
export const AGENT_START = "<!-- stackseal:start -->";
export const AGENT_END = "<!-- stackseal:end -->";

const FRAMEWORK_LINE: Record<Framework, string> = {
  nextjs:
    'Next.js App Router: Server Components by default, `"use client"` only on small interactive leaves, data access and secrets on the server, metadata through the Metadata API.',
  react:
    "React: pure function components, no effect for derived state, state as local as possible, memoisation only when measured.",
  vue: 'Vue: `<script setup lang="ts">` components, composables for shared logic, props down and events up.',
  nuxt: "Nuxt: framework routing and auto-imports, server code in `server/`, `useHead`/`useSeoMeta` for metadata, private pages kept out of search engines.",
  angular:
    "Angular: standalone components, signal inputs, OnPush change detection, built-in control flow, services through dependency injection.",
};

export function agentInstructions(input: {
  framework: Framework;
  tokenFile: string;
  componentsDir: string;
}): string {
  return `${AGENT_START}
## Engineering standards (StackSeal)

Apply these to every change in this repository, even when the request does not mention them. The developer decides what to build; these decide how.

- **Reuse first.** Before creating a component, hook, utility, service or schema, search for an existing one. Prefer reuse, then configuration, a backward-compatible extension (an optional prop or a new variant), then composition. Create something new only when nothing fits or reuse would couple unrelated concepts.
- **Shared UI** lives in \`${input.componentsDir}\`. A new look is a variant of an existing component, not a near-copy.
- **Design tokens.** Colours, type, spacing, radii, elevation and motion come from \`${input.tokenFile}\`. Do not hard-code them in components.
- **Size.** Keep components under 250 lines (300 at most); split by responsibility, not to hit a number.
- **${FRAMEWORK_LINE[input.framework]}**
- **Security, accessibility, SEO.** Validate input at trust boundaries, never expose secrets to client code, label every form control, keep private routes out of search engines.
- **No unrequested dependencies or features.** Prefer framework and browser features; ask before adding a library.
- **Verify.** After a change, run \`npx stackseal audit --changed\` and report what was checked and what was not.

Details: the StackSeal Agent Skill (\`npx skills add AliRazaSaqib/stackseal\`).
${AGENT_END}
`;
}

export interface InstructionFile {
  path: "CLAUDE.md" | "AGENTS.md";
  /** New full content (create) or content with the block appended (update). */
  content: string;
  action: "create" | "update";
}

/**
 * Decides which instruction files to touch:
 * - AGENTS.md exists: append the block there.
 * - CLAUDE.md exists and does not import AGENTS.md: append there too.
 * - CLAUDE.md missing: create it with `@AGENTS.md`, so Claude Code keeps reading AGENTS.md.
 * Files that already contain the markers are left alone.
 */
export function planInstructionFiles(
  existing: { claude?: string | undefined; agents?: string | undefined },
  block: string,
): InstructionFile[] {
  const out: InstructionFile[] = [];
  const has = (text?: string) => text?.includes(AGENT_START) ?? false;
  const append = (text: string) => text.replace(/\s*$/, "\n\n") + block;

  if (existing.agents === undefined)
    out.push({ path: "AGENTS.md", content: block, action: "create" });
  else if (!has(existing.agents))
    out.push({ path: "AGENTS.md", content: append(existing.agents), action: "update" });

  if (existing.claude === undefined)
    out.push({
      path: "CLAUDE.md",
      content: "@AGENTS.md\n",
      action: "create",
    });
  else if (!/^@AGENTS\.md\s*$/m.test(existing.claude) && !has(existing.claude))
    out.push({ path: "CLAUDE.md", content: append(existing.claude), action: "update" });

  return out;
}
