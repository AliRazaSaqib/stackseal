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
  /** docs/architecture.md exists or is being created. */
  architectureDoc?: boolean;
}): string {
  const record = input.architectureDoc
    ? "\n- **Architecture.** `docs/architecture.md` is the record: folder roles, import boundaries, rendering and data decisions, and the security model. Put new code where it says; when a decision changes, update it and record it (`npx stackseal decision add`)."
    : "";
  return `${AGENT_START}
## Engineering standards (StackSeal)

Apply these to every change in this repository, even when the request does not mention them. The person asking may not be technical: they decide what to build; these decide how. Ask only about business requirements you cannot infer (who uses it, what data it holds, who may see what); make the technical decisions yourself and state them briefly.

- **Reuse first.** Before creating a component, hook, utility, service or schema, search for an existing one. Prefer reuse, then configuration, a backward-compatible extension (an optional prop or a new variant), then composition. Create something new only when nothing fits or reuse would couple unrelated concepts.
- **Shared UI** lives in \`${input.componentsDir}\`. A new look is a variant of an existing component, not a near-copy.
- **Design tokens.** Colours, type, spacing, radii, elevation and motion come from \`${input.tokenFile}\`. Do not hard-code them in components.${record}
- **Design.** One responsibility per module, one source of truth per concept, the simplest design that meets the requirement, nothing built for a need that does not exist yet. Keep public component and module APIs backward compatible.
- **Size.** Keep components under 250 lines (300 at most); split by responsibility, not to hit a number.
- **${FRAMEWORK_LINE[input.framework]}**
- **Security by design.** Treat every input as untrusted and validate it with a schema at the trust boundary. Authorize on the server for every private page, action, route and query (deny by default; hiding UI is not authorization). Secrets stay on the server; public env prefixes ship to the browser. No raw HTML from untrusted data. Log without secrets or personal data. Collect the minimum personal data.
- **Accessibility, SEO, performance.** Semantic HTML, labelled controls, keyboard and focus support, AA contrast; metadata on public pages and noindex on private ones; loading, empty and error states; no unnecessary client JavaScript.
- **No unrequested dependencies or features.** Prefer framework and browser features; ask before adding a library.
- **Verify, then report honestly.** After a change, run \`npx stackseal audit --changed\`, plus the project's lint, tests and build when available. Fix what they find. Report what ran, what passed, and what was not verified; never call the app secure or risk-free.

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
  const append = (text: string) => text.trimEnd() + "\n\n" + block;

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
