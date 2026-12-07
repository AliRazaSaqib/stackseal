# Using StackSeal with other coding agents

StackSeal ships one [Agent Skill](https://agentskills.io/specification): the
`skills/stackseal/` folder (`SKILL.md`, `references/`, `assets/`). It sticks to
the fields the open specification defines (`name`, `description`, `license`,
`compatibility`, `metadata`), so every agent below can load the same folder
without changes. The CLI does the deterministic checking. The skill tells the
agent when to run it and how to read its output.

> **Status: documented, not verified end-to-end.** The paths below come from
> each vendor's official documentation, read on 2026-12-08. StackSeal is tested
> with Claude Code. Its behaviour in Codex, Cursor and Copilot has not been
> checked with a scripted evaluation. Agents change quickly, so treat each
> vendor's docs as the source of truth.

## The quick answer

Copy `skills/stackseal/` into **`.claude/skills/stackseal/`** at your
repository root. Claude Code, Cursor and GitHub Copilot all read that folder,
and so does Codex inside VS Code. The Codex CLI reads `.agents/skills/` instead.

```sh
# Project-level install, shared with your team through git
mkdir -p .claude/skills .agents/skills
cp -R path/to/stackseal/skills/stackseal .claude/skills/
cp -R path/to/stackseal/skills/stackseal .agents/skills/   # for the Codex CLI
```

Then install the CLI so the skill can run real checks rather than fall back to
instruction-only mode:

```sh
pnpm add -D stackseal   # not yet on npm: build from a clone and run node packages/cli/dist/index.mjs
```

## Per agent

| Agent          | Project skills                                                                            | Personal skills                             | Instructions file                                                                        | Docs                                                                                                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Claude Code    | `.claude/skills/<name>/SKILL.md`                                                          | `~/.claude/skills/<name>/SKILL.md`          | `CLAUDE.md`                                                                              | [Skills](https://code.claude.com/docs/en/skills), [Plugins](https://code.claude.com/docs/en/discover-plugins)                                                                                    |
| OpenAI Codex   | `.agents/skills/` (every directory from the current one up to the repo root)              | `~/.agents/skills/`                         | `AGENTS.md` (`~/.codex/AGENTS.md`, then one per directory)                               | [Build skills](https://learn.chatgpt.com/docs/build-skills), [AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md)                                                           |
| Cursor         | `.cursor/skills/` or `.agents/skills/`. Also reads `.claude/skills/` and `.codex/skills/` | `~/.cursor/skills/` or `~/.agents/skills/`  | `.cursor/rules/*.mdc`, `AGENTS.md`                                                       | [Skills](https://docs.grok.com/build/agents-window/skills), [Rules](https://docs.grok.com/build/agents-window/rules)                                                                             |
| GitHub Copilot | `.github/skills/`, `.claude/skills/` or `.agents/skills/`                                 | `~/.copilot/skills/` or `~/.agents/skills/` | `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md`, `AGENTS.md` | [About skills](https://docs.github.com/en/copilot/concepts/agents/about-agent-skills), [Create skills](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/create-skills) |

### Claude Code

- Project: `.claude/skills/stackseal/SKILL.md`.
- Personal: `~/.claude/skills/stackseal/SKILL.md`.
- When the same skill exists at several levels, enterprise beats personal and personal beats project.

### OpenAI Codex

- Copy the folder into `.agents/skills/` or `~/.agents/skills/`, or install it with the built-in `$skill-installer` skill.
- Restart Codex if the skill does not appear.
- `AGENTS.md` files are combined up to a 32 KiB limit. Keep any StackSeal note in `AGENTS.md` to one line that points at the skill.

### Cursor

- Cursor's documentation URLs now redirect to `docs.grok.com/build`, which documents the editor's agent window and still uses `.cursor/` paths. These rows have **medium confidence**: the paths are confirmed, but we found no official note explaining the rename.
- Skills: `.cursor/skills/` or `.agents/skills/`. The agent window also loads `.claude/skills/`.
- If skills are not available in your version, use a project rule instead: `.cursor/rules/stackseal.mdc` with `description`, `globs` and `alwaysApply` in its frontmatter. Cursor ignores plain `.md` files in that folder. Paste in the "Commands" and "Reading results" sections of `SKILL.md`.

### GitHub Copilot

- Skills work in the Copilot cloud agent, Copilot CLI and agent mode in VS Code. Availability in other IDEs depends on the version.
- Copilot reads `.claude/skills/`, so the quick-answer install works here too.
- For the cloud agent, check the CLI in to the repository (as a dev dependency) so the sandbox can run it.
- Repository-wide instructions go in `.github/copilot-instructions.md`.

## What carries over and what does not

| Works everywhere                                                                       | Agent-specific                                                 |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `SKILL.md` frontmatter (`name`, `description`, `license`, `compatibility`, `metadata`) | Slash invocation (`/stackseal`) and its argument hints         |
| `references/` loaded on demand                                                         | Tool permissions (`allowed-tools` is experimental in the spec) |
| Running `stackseal` through the agent's shell tool                                     | Plugin marketplaces (Claude Code only)                         |
| JSON, SARIF and Markdown reports                                                       | Hooks that run StackSeal automatically                         |

StackSeal never relies on agent-specific features for correctness. The CLI's
exit codes and the JSON report carry the result in every agent.

## Checking a copied skill

```sh
stackseal integrity                       # finds .claude/skills/stackseal, .agents/skills/stackseal, ...
stackseal integrity --skill path/to/skill # or check a specific folder
```

The CLI ships a SHA-256 manifest of every skill file
(`skills/stackseal.manifest.json` in the repository). `integrity` reports
changed, missing and extra files, plus any symlinks, and exits 14 if anything
differs. Line-ending differences (CRLF checkouts) do not count as changes.

A matching checksum only shows the files are unchanged since the manifest was
written. It does not prove who wrote them: provenance on a published package
does that (see the [release checklist](release-checklist.md)).
