# Workflows

## Contents

- Build (new app or feature)
- Bootstrap: see [bootstrap.md](bootstrap.md)
- Audit and Ship
- Review (PR or change set)
- Refactor and Modernize
- Secure, SEO, Design, Optimize, Test
- Explain

## Build

1. **Discover.** Ask only the questions that change the architecture: who the users are, which data is sensitive, which routes are public and which are private, auth needs, the expected scale, and the deployment target. Run `stackseal detect` on an existing repo. Do not assume anything about missing information.
2. **Choose a profile** (Minimal, MVP, Standard, Enterprise) and a blueprint from [architecture-profiles.md](architecture-profiles.md). State your reasoning. Never impose Enterprise structure on a prototype.
3. **Threat model** using STRIDE over the trust boundaries ([security.md](security.md)). Record the assets, entry points, mitigations and residual risks.
4. **Classify routes** as public (indexable) or private (authenticated, noindex). Put private globs in `stackseal.config.json` → `routes.private`.
5. **Set up the foundation** before building screens: for a new app, create it with the official tool and run `stackseal init --bootstrap` ([bootstrap.md](bootstrap.md)); otherwise put design tokens in one global stylesheet ([design-system.md](design-system.md)) and reuse the shared components.
6. **Implement** using framework-native patterns (see the framework guide), typed contracts, runtime validation at trust boundaries, and loading, empty and error states.
7. **Add tests and CI**, using the GitHub Actions example in the StackSeal repository's docs.
8. **Verify:** run `stackseal audit`, then manual checks for anything the CLI marks unavailable.
9. **Deliver** the plan, the implementation, the audit result, the gate status and the remaining risks.

Write a short implementation plan with acceptance criteria before writing code, and get the user's agreement on it.

## Audit and Ship

1. `stackseal doctor`: fix config errors first.
2. `stackseal audit --format json --save`.
3. Triage: confirmed findings first, then potential ones. For each potential finding, read the code and decide. Say which you checked.
4. `stackseal gate`. If it reports `incomplete`, name the required checks that are missing and how to enable them (for example, install gitleaks). Do not mark the result ready.
5. Manual pass for what static analysis cannot see: authorization on every private route and API, rendered metadata, keyboard navigation, contrast and focus order. Label it `manual`.

## Review

1. `stackseal review --base <target branch>` (or `--staged` before a commit). It combines:
   - the changed-files audit;
   - findings that are new compared with `.stackseal/baseline.json`;
   - component API changes (removed or newly required props) and the files that use them;
   - affected routes and the tests to run.

   Use `--format json` to read it, or the default Markdown for a PR summary. It exits 10 when blocked and 11 when incomplete.

2. Read the changed files and the affected routes. Look for authorization gaps, missing input validation, secrets, new client/server boundary crossings, and missing tests for the affected modules.
3. For each component API change, check every listed consumer, or make the change backward compatible (see [react-reuse-first](react-reuse-first.md)).
4. If a project-wide file changed (package.json, tsconfig, framework config, lockfile), recommend a full audit. `review` lists these under "Full audit recommended".
5. For CI, copy `assets/github/stackseal-review.yml` (least-privilege `pull_request` workflow, no secrets, SARIF upload only for same-repository branches).

## Refactor and Modernize

1. `stackseal baseline` before touching anything.
2. Change things incrementally while preserving behaviour. Avoid blanket rewrites and framework migrations unless the user asked for them, and explain the trade-off when they do.
3. `stackseal drift`: there should be no new findings. Report resolved findings and comparable score changes only.

## Category workflows

- **Secure:** `audit --security`, then [security.md](security.md). Confirmed critical findings (live credentials) come first: rotate the credential, then remove it.
- **SEO:** `audit --seo`, then [seo.md](seo.md). Static checks are not indexing evidence.
- **Design:** `audit --design`, then [design-system.md](design-system.md). Migrate literals to tokens one component family at a time.
- **Optimize:** [accessibility-performance.md](accessibility-performance.md). Performance needs a Lighthouse run in a trusted environment, with the user's approval. Never invent scores.
- **Test:** add tests for the modules `impact` lists. Cover failure paths (authorization denied, validation errors), not just happy paths.

## Explain

Use `detect` and `analyze` output plus targeted file reads. Explain the architecture, the data flow and the trust boundaries. Do not dump whole files.
