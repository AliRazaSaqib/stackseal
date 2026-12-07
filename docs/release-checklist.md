# Release checklist

Releases need explicit maintainer approval. Nothing is published automatically.

1. `pnpm check` is green locally and CI is green on Linux, macOS and Windows.
2. `pnpm self-audit` is reviewed; the gate is not `blocked`. The website passes `audit --root apps/web` statically and with `--url --browser --lighthouse` against `pnpm --filter @stackseal/web start`.
3. `pnpm bench` results are committed and reviewed (`pnpm check` fails if accuracy changed without regenerating them).
4. Versions are in sync: `packages/cli/package.json`, `packages/core/src/version.ts`, `.claude-plugin/plugin.json`, `skills/stackseal/SKILL.md` `metadata.version` (a test checks the first two).
5. `pnpm changeset version`; review CHANGELOG.md.
6. Pack and inspect: `cd packages/cli && pnpm pack`, then check that the tarball contains only `dist/`, `schema/`, `README.md`, `LICENSE`, `package.json`.
7. Clean-install smoke test (CI does this as well): install the tarball in an empty directory and run `npx --no-install stackseal --version` and `gate` on a fixture.
8. Name check: npm `stackseal` was free on 2026-12-07 (see the research doc). Re-check before the first publish. The GitHub org `stackseal` belongs to someone else; this project lives at `AliRazaSaqib/stackseal`. Trademark availability has not been verified.
9. With approval: `npm publish --provenance` from CI (trusted publishing), tag the release, and announce the plugin marketplace path.
10. Website deployment (optional, with approval): follow [DEPLOYMENT.md](DEPLOYMENT.md) and verify the preview with rendered checks before promoting.
