# Workflows

## Contents

- Build (new app or feature)
- Existing codebase
- Bootstrap: see [bootstrap.md](bootstrap.md)
- Audit and Ship
- Review (PR or change set)
- Refactor and Modernize
- Secure, SEO, Design, Optimize, Test
- Explain

## Build

1. **Discover.** Turn the request into requirements ([bootstrap.md](bootstrap.md#from-a-plain-request)). Ask only the business questions whose answers change the architecture and cannot be inferred: who the users are and whether they sign in, which data is personal or financial, who may see or change what, and what must rank in search. Decide the technical rest yourself (framework, rendering, structure, libraries) and state it. Where an answer is missing and matters for security, choose the safer default and say so. Run `stackseal detect` on an existing repo.
2. **Choose a profile** (Minimal, MVP, Standard, Enterprise) and a blueprint from [architecture-profiles.md](architecture-profiles.md). State your reasoning. Never impose Enterprise structure on a prototype.
3. **Threat model** using STRIDE over the trust boundaries ([security.md](security.md)). Record the assets, entry points, mitigations and residual risks in the security model of `docs/architecture.md` (the bootstrap writes a starting version).
4. **Classify routes** as public (indexable) or private (authenticated, noindex). Put private globs in `stackseal.config.json` → `routes.private`.
5. **Set up the foundation** before building screens: for a new app, create it with the official tool and run `stackseal init --bootstrap` ([bootstrap.md](bootstrap.md)); otherwise put design tokens in one global stylesheet ([design-system.md](design-system.md)) and reuse the shared components.
6. **Implement** using framework-native patterns (see the framework guide), typed contracts, runtime validation at trust boundaries, and loading, empty and error states.
7. **Add tests and CI.** Test the failure paths too (validation errors, authorization denied, another user's data). The bootstrap adds a CI workflow when there is none.
8. **Verify:** `stackseal audit`, then the project's lint, typecheck, tests and production build (with the user's approval, rule 3), then `stackseal gate`. Fix what fails and re-run. Do manual checks for what the CLI marks unavailable, and label them `manual`.
9. **Deliver** in plain language: what was built, the decisions and why, the evidence (each check, its label and result), the gate status, and the remaining risks and unverified items with who should act on them. Tick the items of the before-launch checklist in `docs/architecture.md` only when they were verified.

Write a short implementation plan with acceptance criteria before writing code, and get the user's agreement on it.

## Existing codebase

Work the way the codebase already works; a non-technical user should never have to explain its conventions.

1. **Learn it** before the first change: `stackseal dna` (libraries by role, UI kit or shadcn/ui, component naming, role folders, components with their props and how often they are used), `stackseal detect`, `docs/architecture.md` and `.stackseal/decisions.json` if they exist, then read the files nearest the change: similar components, hooks or composables, services, schemas, the state and API patterns, error handling and tests.
2. **Map the request** onto what exists: which feature folder owns it, which components, hooks and services it reuses or extends, which contracts (props, API shapes, routes) it touches. `stackseal impact <file>` lists the consumers of anything you change.
3. **Implement consistently**: same libraries, folder layout, naming, CSS approach and tokens, state and data-fetching patterns, error handling and test style. Never introduce a second library, design system or pattern for a job that is already done, or a dependency the change does not need. Keep public contracts backward compatible.
4. **Improve, do not replicate, weaknesses** within the change's scope: validate the input you touch, add the missing authorization check, replace a colour literal with a token. Mention larger problems you saw (with `stackseal audit` evidence) instead of fixing them unasked.
5. **Verify** with `stackseal audit --changed`, then the project's own lint, typecheck, tests and build (with approval, rule 3). Record conventions the user confirms with `stackseal decision add`.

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
