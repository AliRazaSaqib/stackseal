# Release checklist

Releases need explicit maintainer approval. Nothing is published automatically.

1. `pnpm check` is green locally and CI is green on Linux, macOS and Windows.
2. `pnpm self-audit` is reviewed; the gate is not `blocked`. The website passes `audit --root apps/web` statically and with `--url --browser --lighthouse` against `pnpm --filter @stackseal/web start`.
3. `pnpm bench` results are committed and reviewed (`pnpm check` fails if accuracy changed without regenerating them).
4. Versions are in sync: `packages/cli/package.json`, `packages/core/src/version.ts`, `.claude-plugin/plugin.json`, `skills/stackseal/SKILL.md` `metadata.version` (a test checks the first two).
5. `pnpm changeset version`; review CHANGELOG.md.
6. Pack and inspect: `cd packages/cli && pnpm pack`, then check that the tarball contains only `dist/` (including `dist/skill-manifest.json`), `schema/`, `README.md`, `LICENSE`, `package.json`. `pnpm skill:manifest` must have been run after the last skill change (`pnpm check` fails otherwise).
7. Clean-install smoke test (CI does this as well): install the tarball in an empty directory and run `npx --no-install stackseal --version` and `gate` on a fixture.
8. Name check: npm `stackseal` was free on 2026-12-07 (see the research doc). Re-check before the first publish. The GitHub org `stackseal` belongs to someone else; this project lives at `AliRazaSaqib/stackseal`. Trademark availability has not been verified.
9. With approval, run the prepared [release workflow](../.github/workflows/release.yml):
   - Push the `vX.Y.Z` tag. The verify job runs `pnpm check`, checks that the tag matches the package version, packs the CLI, checks the tarball's file list, smoke-tests a clean install (including `stackseal integrity`), and uploads the tarball, a CycloneDX SBOM (`npm sbom`), `SHA256SUMS` and the skill manifest as a workflow artifact.
   - Publishing is a separate manual run with `publish: true`. It waits for approval in the `npm-publish` environment, re-checks the tarball's SHA-256 against the verify job, and runs `npm publish --provenance` through npm trusted publishing (configure the trusted publisher for this repository and workflow on npmjs.com first; no npm token is stored).
   - Attach the SBOM and `SHA256SUMS` to the GitHub release and announce the plugin marketplace path.
   - Provenance is what shows a package was built by this workflow from this repository. Checksums and the skill manifest only show that files are unchanged.
10. Website deployment (optional, with approval): follow [DEPLOYMENT.md](DEPLOYMENT.md) and verify the preview with rendered checks before promoting.
