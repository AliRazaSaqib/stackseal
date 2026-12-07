# Release checklist

Releases need explicit maintainer approval. Nothing is published automatically: CI only verifies, the version PR only bumps versions, and a staged npm version stays private until it is approved with 2FA.

Facts this checklist relies on (checked 2026-12-08): npm trusted publishing needs npm 11.5.1+ and Node 22.14+, and can only be configured for a package that **already exists** on npm ([docs](https://docs.npmjs.com/trusted-publishers)). `npm stage publish` can create a new package from a local session ([changelog](https://github.blog/changelog/2026-10-02-npm-staged-publishing-now-supports-creating-new-packages/)). Provenance is added automatically when publishing through trusted publishing from GitHub Actions.

## One-time setup

**GitHub** (repository Settings):

1. Environments → New environment `npm-publish`: add yourself as a required reviewer, and limit deployment branches to `main`.
2. Actions → General → Workflow permissions: allow GitHub Actions to create pull requests (needed by the version PR workflow).
3. Security → Private vulnerability reporting: enable it (SECURITY.md links to it).
4. About: add the homepage (the website URL) and topics, for example `security`, `seo`, `accessibility`, `nextjs`, `react`, `vue`, `nuxt`, `angular`, `agent-skills`, `claude-code`, `cli`, `sarif`.

**npm** (after the first version exists, see below):

5. Trusted publisher: on npmjs.com, package `stackseal` → Settings → Trusted publishing → GitHub Actions, with user `AliRazaSaqib`, repository `stackseal`, workflow `release.yml`, environment `npm-publish`. Or from a terminal:

   ```bash
   npm trust github stackseal --file release.yml --repository AliRazaSaqib/stackseal --env npm-publish
   ```

   A new trusted publisher must be used for a successful publish within 2 days or it expires.

6. After the first trusted publish works: package Settings → Publishing access → "Require two-factor authentication and disallow tokens".

## First release (0.1.0)

The package does not exist yet, so the first version is published from your machine. It uses the exact tarball that CI verified.

1. CI is green on Linux, macOS and Windows for the commit on `main`.
2. Actions → Release → Run workflow on `main` with `publish` unchecked. Wait for the `verify` job to pass.
3. Download and check its artifact, from the repository root:

   ```bash
   gh run download <run-id> --repo AliRazaSaqib/stackseal --name release --dir release
   cd release
   shasum -a 256 -c SHA256SUMS
   ```

4. Stage and approve the publish (npm asks for 2FA):

   ```bash
   npm login
   npm stage publish stackseal-0.1.0.tgz --access public
   npm stage list stackseal
   npm stage approve <stage-id>
   npm view stackseal version          # 0.1.0
   ```

   This first version has no provenance statement, because it was not published from CI. Every later version gets one.

5. Create the GitHub release with the same files:

   ```bash
   gh release create v0.1.0 stackseal-0.1.0.tgz sbom.cdx.json stackseal-skill.zip stackseal.manifest.json SHA256SUMS \
     --repo AliRazaSaqib/stackseal --target main --title v0.1.0 --notes-file ../CHANGELOG.md
   ```

6. Do the npm one-time setup above (steps 5 and 6).
7. Verify as a user would, in a new empty folder:

   ```bash
   npm install --global stackseal && stackseal --version && stackseal doctor
   npx skills add AliRazaSaqib/stackseal --agent claude-code --skill stackseal -y
   stackseal integrity
   ```

   Then open Claude Code in that folder and type `/stackseal`.

## Every later release

1. Each pull request that changes the CLI adds a changeset (`pnpm changeset`).
2. On `main`, the Version PR workflow opens "chore: version packages". It bumps `packages/cli/package.json` and writes the package changelog. Before merging it, sync the other version fields (`packages/core/src/version.ts`, `.claude-plugin/plugin.json`, `skills/stackseal/SKILL.md` `metadata.version`), run `pnpm skill:manifest`, and update `CHANGELOG.md`. A test checks that the CLI and core versions match.
   Pull requests opened by `GITHUB_TOKEN` do not start other workflows. Close and reopen the version PR (or push a commit to its branch) so CI runs on it.
3. Merge the version PR.
4. Actions → Release → Run workflow on `main` with `publish` checked, then approve the `npm-publish` environment. The workflow:
   - runs `pnpm check`, refuses a version that is already on npm, packs the CLI once, checks the tarball's file list, installs it in a clean project, installs the skill with `npx skills add` and runs `stackseal integrity`;
   - builds a CycloneDX SBOM, the skill ZIP and `SHA256SUMS`;
   - stages that exact tarball on npm with trusted publishing (no token);
   - creates a **draft** GitHub release with the same files.
5. Approve the stage: `npm stage list stackseal`, then `npm stage approve <stage-id>` (or on npmjs.com).
6. Publish the draft GitHub release.

Provenance shows that a package was built by this workflow from this repository. Checksums and the skill manifest only show that files are unchanged.

## Before any release

- `pnpm self-audit` is reviewed and the gate is not `blocked`. The website passes `audit --root apps/web`, statically and with `--url --browser --lighthouse` against `pnpm --filter @stackseal/web start`.
- `pnpm bench` results are committed (`pnpm check` fails if accuracy changed without regenerating them).
- The npm name was free on 2026-12-08 (`npm view stackseal` returned 404, and so did `stack-seal`, `stack_seal` and `stack.seal`). The GitHub org `stackseal` belongs to someone else; this project lives at `AliRazaSaqib/stackseal`. Trademark availability has not been checked.

## Website

See [DEPLOYMENT.md](DEPLOYMENT.md).
