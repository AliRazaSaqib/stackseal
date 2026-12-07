# ADR 0006: Agent Skill design

Status: accepted · 2026-12-07 · research: docs/research/2026-12-07-research.md

- Frontmatter: `name`, `description` (469 characters, trigger-oriented), `license`, `compatibility`, and `metadata.version`. There is no top-level `version` field: the spec does not define one.
- **No `allowed-tools`.** Project skills' `allowed-tools` also apply in untrusted directories and headless runs. StackSeal should go through the user's normal permission prompts.
- CLI discovery uses `stackseal --version`, then `npx --no-install stackseal --version`. `--no-install` prevents a silent download. Installing needs user approval.
- Instruction-only fallback: every result is labelled `manual` or `unavailable`, using `assets/manual-report-template.md`.
- Progressive disclosure: SKILL.md is 53 lines. References are one level deep and loaded per workflow; files over 100 lines have a table of contents (enforced by `tests/skill.test.ts`). `references/rules.md` is generated from the rule registry.
- Workflows (Build, Audit, Review…) are described as workflows, not slash commands.
- Distribution: manual copy to `~/.claude/skills` or `.claude/skills`; a Claude Code plugin marketplace manifest in `.claude-plugin/` (validated with `claude plugin validate .`); `npx skills add` discovers `skills/stackseal`. There is no `scripts/` directory yet: the CLI is the deterministic script layer, and an empty folder would be a placeholder.
